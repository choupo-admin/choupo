/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
-------------------------------------------------------------------------------
File
    EvaluationPool.cpp

Description
    See EvaluationPool.H.  The child's five steps, in order, right after
    fork: PR_SET_PDEATHSIG, /dev/null onto fds 1 and 2, solver::setThreadCap,
    RLIMIT_CPU, body + record + _exit.  The parent flushes before each fork,
    closes the write end after each fork, reads each pipe to end of file
    before waitpid, retries EINTR, and kills the live children on SIGINT or
    SIGTERM before re-raising.
\*---------------------------------------------------------------------------*/

#include "EvaluationPool.H"
#include <functional>
#include <stdexcept>
#include "solver/ParallelFor.H"

#include <algorithm>
#include <atomic>
#include <cerrno>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <deque>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <map>
#include <sstream>

#if defined(__EMSCRIPTEN__) || defined(_WIN32)
#define CHOUPO_POOL_SERIAL_ONLY 1
#else
#include <csignal>
#include <fcntl.h>
#include <poll.h>
#include <sys/resource.h>
#include <sys/time.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <unistd.h>
#if defined(__linux__)
#include <sys/prctl.h>
#endif
#endif

namespace Choupo
{

#ifndef CHOUPO_POOL_SERIAL_ONLY
namespace
{

// ------------------------------------------------------------------ wire --

void putBytes(std::string& out, const void* p, std::size_t n)
{
    out.append(static_cast<const char*>(p), n);
}
void putU64(std::string& out, std::uint64_t v) { putBytes(out, &v, sizeof v); }
void putStr(std::string& out, const std::string& s)
{
    putU64(out, s.size());
    out.append(s);
}

std::string encode(const EvalRecord& r)
{
    std::string body;
    const unsigned char flags = static_cast<unsigned char>((r.ok ? 1 : 0)
                              | (r.closureUnpublished ? 2 : 0));
    putBytes(body, &flags, 1);
    putBytes(body, &r.f, sizeof r.f);
    putU64(body, r.c.size());
    if (!r.c.empty()) putBytes(body, r.c.data(), r.c.size() * sizeof(scalar));
    const std::int32_t fk = r.failKind;
    putBytes(body, &fk, sizeof fk);
    putStr(body, r.cause);
    putStr(body, r.closureKey);
    putStr(body, r.text);
    const std::int32_t jt = r.jacobianThreads;
    putBytes(body, &jt, sizeof jt);
    std::string out;
    putU64(out, body.size());
    out.append(body);
    return out;
}

struct Reader
{
    const std::string& s;
    std::size_t pos;
    bool bad = false;
    bool take(void* dst, std::size_t n)
    {
        if (bad || pos + n > s.size()) { bad = true; return false; }
        std::memcpy(dst, s.data() + pos, n);
        pos += n;
        return true;
    }
    std::string str()
    {
        std::uint64_t n = 0;
        if (!take(&n, sizeof n) || n > s.size() - pos) { bad = true; return {}; }
        std::string r = s.substr(pos, static_cast<std::size_t>(n));
        pos += static_cast<std::size_t>(n);
        return r;
    }
};

//  false: short or malformed (the child did not finish its record).
bool decode(const std::string& raw, EvalRecord& r)
{
    if (raw.size() < sizeof(std::uint64_t)) return false;
    std::uint64_t len = 0;
    std::memcpy(&len, raw.data(), sizeof len);
    if (raw.size() != sizeof len + len) return false;
    Reader in{raw, sizeof len};
    unsigned char flags = 0;
    std::uint64_t nc = 0;
    std::int32_t fk = 0;
    in.take(&flags, 1);
    in.take(&r.f, sizeof r.f);
    in.take(&nc, sizeof nc);
    if (in.bad || nc > (raw.size() - in.pos) / sizeof(scalar)) return false;
    r.c.assign(static_cast<std::size_t>(nc), 0.0);
    if (nc) in.take(r.c.data(), static_cast<std::size_t>(nc) * sizeof(scalar));
    in.take(&fk, sizeof fk);
    r.cause = in.str();
    r.closureKey = in.str();
    r.text = in.str();
    std::int32_t jt = 0;
    in.take(&jt, sizeof jt);
    r.jacobianThreads = jt;
    if (in.bad) return false;
    r.ok = (flags & 1) != 0;
    r.closureUnpublished = (flags & 2) != 0;
    r.failKind = fk;
    return true;
}

// ------------------------------------------------------------- the machine --

//  MemAvailable in bytes; 0 when unknown.
std::uint64_t memAvailableBytes()
{
    std::ifstream f("/proc/meminfo");
    std::string key;
    std::uint64_t kb = 0;
    std::string unit;
    while (f >> key >> kb >> unit)
        if (key == "MemAvailable:") return kb * 1024ull;
    return 0;
}

//  Threads of this process, from /proc/self/status; 0 when unreadable.
int threadsOfThisProcess()
{
    std::ifstream f("/proc/self/status");
    std::string line;
    while (std::getline(f, line))
        if (line.rfind("Threads:", 0) == 0) return std::atoi(line.c_str() + 8);
    return 0;
}

std::string signalName(int sig)
{
    switch (sig)
    {
        case SIGSEGV: return "SIGSEGV";
        case SIGFPE:  return "SIGFPE";
        case SIGABRT: return "SIGABRT";
        case SIGBUS:  return "SIGBUS";
        case SIGILL:  return "SIGILL";
        case SIGXCPU: return "SIGXCPU";
        case SIGKILL: return "SIGKILL";
        case SIGTERM: return "SIGTERM";
        case SIGINT:  return "SIGINT";
        case SIGHUP:  return "SIGHUP";
        default:      return "signal " + std::to_string(sig);
    }
}

// ------------------------------------------- live children and the handler --

constexpr std::size_t kMaxLive = 1024;
std::atomic<pid_t> g_live[kMaxLive];     // 0 = free slot

extern "C" void poolSignalHandler(int sig)
{
    for (std::size_t i = 0; i < kMaxLive; ++i)
    {
        const pid_t p = g_live[i].load();
        if (p > 0) ::kill(p, SIGKILL);
    }
    ::signal(sig, SIG_DFL);
    ::raise(sig);
}

class SignalScope
{
public:
    SignalScope()
    {
        struct sigaction sa;
        std::memset(&sa, 0, sizeof sa);
        sa.sa_handler = poolSignalHandler;
        sigemptyset(&sa.sa_mask);
        ::sigaction(SIGINT, &sa, &oldInt_);
        ::sigaction(SIGTERM, &sa, &oldTerm_);
    }
    ~SignalScope()
    {
        ::sigaction(SIGINT, &oldInt_, nullptr);
        ::sigaction(SIGTERM, &oldTerm_, nullptr);
    }
    SignalScope(const SignalScope&) = delete;
    SignalScope& operator=(const SignalScope&) = delete;
private:
    struct sigaction oldInt_, oldTerm_;
};

struct Child
{
    pid_t       pid = 0;
    int         fd = -1;
    std::size_t index = 0;
    std::size_t slot = 0;
    std::string raw;
};

//  How one child ended.
struct Ending
{
    enum Kind { Record, Crashed, TimedOut, NotCarriedOut } kind = NotCarriedOut;
    EvalRecord  rec;
    std::string what;       // signal or errno text, for the notice and the cause
};

void writeAll(int fd, const std::string& s)
{
    std::size_t done = 0;
    while (done < s.size())
    {
        const ssize_t n = ::write(fd, s.data() + done, s.size() - done);
        if (n < 0)
        {
            if (errno == EINTR) continue;
            return;
        }
        done += static_cast<std::size_t>(n);
    }
}

//  A CHILD WRITES NOTHING TO THE CASE DIRECTORY (design A.3).  The report
//  writers (sizing, pinch, economics, ...) open "reports/..." relative to the
//  working directory and the engine offers no write switch, so the child works
//  in a private directory whose entries are symlinks to every entry of the case
//  directory except `reports`; reads go through the links, every write lands
//  in the private `reports`, which the parent removes with the whole root.
//  False only if that directory could not be built.
bool enterScratch(const std::string& root, std::size_t index,
                  const std::vector<std::filesystem::path>& entries)
{
    namespace fs = std::filesystem;
    std::error_code ec;
    const fs::path dir = fs::path(root) / std::to_string(index);
    fs::create_directories(dir, ec);
    if (ec) return false;
    for (const auto& e : entries)
    {
        fs::create_symlink(e, dir / e.filename(), ec);
        if (ec) return false;
    }
    return ::chdir(dir.c_str()) == 0;
}

[[noreturn]] void childMain(int wfd, const EvaluationPool::Options& o, const sVector& x,
                            const std::function<EvalRecord(const sVector&)>& body,
                            const std::string& scratchRoot, std::size_t index,
                            const std::vector<std::filesystem::path>& entries)
{
#if defined(__linux__)
    ::prctl(PR_SET_PDEATHSIG, SIGKILL);                                   // 1
#endif
    ::signal(SIGINT, SIG_DFL);      // the parent's handler is not the child's
    ::signal(SIGTERM, SIG_DFL);
    const int nul = ::open("/dev/null", O_WRONLY);                        // 2
    if (nul >= 0)
    {
        ::dup2(nul, 1);
        ::dup2(nul, 2);
        if (nul > 2) ::close(nul);
    }
    solver::setThreadCap(o.childThreadCap);                               // 3
    struct rlimit nocore{0, 0};
    ::setrlimit(RLIMIT_CORE, &nocore);
    if (o.cpuLimitSeconds > 0.0)                                          // 4
    {
        const rlim_t s = static_cast<rlim_t>(std::max(1.0, std::ceil(o.cpuLimitSeconds)));
        struct rlimit rl{s, s + 2};
        ::setrlimit(RLIMIT_CPU, &rl);
    }
    const bool isolated = enterScratch(scratchRoot, index, entries);      // 5
    EvalRecord r;
    if (!isolated)       // no private directory: write nothing at all rather than race
    {
        r.ok = false;
        r.cause = "the child could not build its private working directory";
        writeAll(wfd, encode(r));
        ::close(wfd);
        ::_exit(0);
    }
    try { r = body(x); }
    catch (const std::exception& e)
    {
        r = EvalRecord{};
        r.ok = false;
        r.cause = std::string("exception in the evaluation: ") + e.what();
    }
    catch (...)
    {
        r = EvalRecord{};
        r.ok = false;
        r.cause = "unknown exception in the evaluation";
    }
    //  What the child's own Jacobian rule would use now, after the body has
    //  solved: the parent reads the maximum over the records (a cap that did
    //  not hold shows as a number above the per-child cap).
    r.jacobianThreads = static_cast<int>(solver::jacobianThreads(1000));
    writeAll(wfd, encode(r));
    ::close(wfd);
    ::_exit(0);
}

std::string errnoText(int e)
{
    return std::string(std::strerror(e)) + " (errno " + std::to_string(e) + ")";
}

} // namespace
#endif

// ---------------------------------------------------------------------------

EvaluationPool::EvaluationPool(Options opts) : opts_(std::move(opts))
{
    if (opts_.threads < 1) opts_.threads = 1;
#ifdef CHOUPO_POOL_SERIAL_ONLY
    forks_ = false;
    why_ = "this build has no processes";
#else
    const char* env = std::getenv("CHOUPO_EVALUATION_POOL");
    if (env && std::string(env) == "serial")
    {
        forks_ = false;
        why_ = "CHOUPO_EVALUATION_POOL=serial";
    }
    else
    {
        forks_ = true;
#ifndef CHOUPO_POOL_SERIAL_ONLY
        opts_.threads = std::min<std::size_t>(opts_.threads, kMaxLive);
#endif
    }
#endif
}

namespace
{
std::string g_hostBinary;
bool        g_hostWrites = false;
std::size_t g_remotePasses = 0;
}

void EvaluationPool::setHost(const std::string& binary, bool writesInstants)
{
    g_hostBinary = binary;
    g_hostWrites = writesInstants;
}
const std::string& EvaluationPool::hostBinary() { return g_hostBinary; }
bool EvaluationPool::hostWritesInstants() { return g_hostWrites; }
void EvaluationPool::noteRemotePasses(std::size_t n) { g_remotePasses += n; }
std::size_t EvaluationPool::remotePasses() { return g_remotePasses; }

std::string EvaluationPool::describe() const
{
    if (!forks_) return "serial: " + why_;
    return std::to_string(opts_.threads) + (opts_.threads == 1 ? " process" : " processes")
         + " (fork)";
}

std::vector<EvalRecord> EvaluationPool::run(
    const std::vector<sVector>& xs,
    const std::function<EvalRecord(const sVector&)>& body)
{
    std::vector<EvalRecord> out(xs.size());

    if (!forks_)
    {
        for (std::size_t k = 0; k < xs.size(); ++k)
        {
            try { out[k] = body(xs[k]); }
            catch (const std::exception& e)
            {
                out[k] = EvalRecord{};
                out[k].cause = std::string("exception in the evaluation: ") + e.what();
            }
            catch (...)
            {
                out[k] = EvalRecord{};
                out[k].cause = "unknown exception in the evaluation";
            }
        }
        return out;
    }

#ifdef CHOUPO_POOL_SERIAL_ONLY
    return out;
#else
    if (xs.empty()) return out;

    // A fork from a multi-threaded parent copies only the calling thread and
    // any lock another thread held stays locked for ever in the child.
    const int nThreads = threadsOfThisProcess();
    if (nThreads > 1)
        throw std::runtime_error(
            "EvaluationPool: refused -- this process has " + std::to_string(nThreads)
            + " threads (/proc/self/status); a fork would copy locks held by threads"
              " that do not exist in the child");

    //  The children's private working directories (see enterScratch).
    namespace fs = std::filesystem;
    struct ScratchRoot
    {
        std::string path;
        ~ScratchRoot() { if (!path.empty()) { std::error_code ec; fs::remove_all(path, ec); } }
    } scratch;
    std::vector<fs::path> caseEntries;
    {
        std::error_code ec;
        const fs::path cwd = fs::current_path(ec);
        std::string tmpl = (fs::temp_directory_path(ec) / "choupo-pool-XXXXXX").string();
        if (ec || !::mkdtemp(&tmpl[0]))
            throw std::runtime_error("EvaluationPool: cannot create the children's private"
                                     " working directory root under " + tmpl);
        scratch.path = tmpl;
        for (const auto& e : fs::directory_iterator(cwd, ec))
            if (e.path().filename() != "reports") caseEntries.push_back(e.path());
    }

    SignalScope signals;
    struct Reaper                                   // children left over by a throw
    {
        std::vector<Child>& l;
        ~Reaper()
        {
            for (auto& c : l)
            {
                ::kill(c.pid, SIGKILL);
                ::close(c.fd);
                int st = 0;
                while (::waitpid(c.pid, &st, 0) < 0 && errno == EINTR) {}
                g_live[c.slot].store(0);
            }
        }
    };
    for (auto& s : g_live) s.store(0);

    std::map<std::size_t, bool> retried;            // index -> already re-run once
    std::deque<std::size_t> pending;                // indices not yet launched, in order
    for (std::size_t k = 0; k < xs.size(); ++k) pending.push_back(k);
    std::deque<std::size_t> retryQueue;             // not carried out, to re-run alone
    std::vector<Child> live;
    Reaper reaper{live};
    std::uint64_t maxChildRss = 0;                  // bytes, from wait4
    bool memoryNoticed = false;
    constexpr std::uint64_t kReserve = 2ull * 1024 * 1024 * 1024;

    auto memAvailableText = []
    {
        const std::uint64_t m = memAvailableBytes();
        return std::to_string(m / (1024ull * 1024)) + " MB available";
    };

    auto launch = [&](std::size_t index) -> bool    // false: fork failed
    {
        int fds[2];
        if (::pipe(fds) != 0) return false;
        std::cout.flush(); std::cerr.flush(); std::clog.flush();
        std::fflush(nullptr);
        const pid_t pid = ::fork();
        if (pid < 0)
        {
            const int e = errno;
            ::close(fds[0]); ::close(fds[1]);
            errno = e;
            return false;
        }
        if (pid == 0)
        {
            ::close(fds[0]);
            // Close the read ends of the siblings this child inherited.
            for (const auto& c : live) ::close(c.fd);
            childMain(fds[1], opts_, xs[index], body, scratch.path, index, caseEntries);
        }
        ::close(fds[1]);                            // the parent's copy of the write end
        Child c;
        c.pid = pid; c.fd = fds[0]; c.index = index;
        for (std::size_t i = 0; i < kMaxLive; ++i)
            if (g_live[i].load() == 0) { g_live[i].store(pid); c.slot = i; break; }
        live.push_back(std::move(c));
        return true;
    };

    auto finish = [&](Child& c) -> Ending
    {
        // c.fd read to end of file; now reap.
        int status = 0;
        struct rusage ru;
        std::memset(&ru, 0, sizeof ru);
        pid_t w;
        do { w = ::wait4(c.pid, &status, 0, &ru); } while (w < 0 && errno == EINTR);
        g_live[c.slot].store(0);
        ::close(c.fd);
        maxChildRss = std::max<std::uint64_t>(maxChildRss,
                          static_cast<std::uint64_t>(ru.ru_maxrss) * 1024ull);
        Ending e;
        if (w < 0) { e.kind = Ending::NotCarriedOut; e.what = "waitpid: " + errnoText(errno); return e; }
        if (WIFSIGNALED(status))
        {
            const int sig = WTERMSIG(status);
            e.what = signalName(sig);
            switch (sig)
            {
                case SIGSEGV: case SIGFPE: case SIGABRT: case SIGBUS: case SIGILL:
                    e.kind = Ending::Crashed;
                    e.rec.cause = "the evaluation crashed (" + e.what + ")";
                    break;
                case SIGXCPU:
                    e.kind = Ending::TimedOut;
                    e.rec.cause = "the evaluation did not finish within its CPU limit of "
                                + std::to_string(opts_.cpuLimitSeconds) + " s (SIGXCPU)";
                    break;
                default:
                    e.kind = Ending::NotCarriedOut;
            }
            return e;
        }
        if (WIFEXITED(status) && WEXITSTATUS(status) == 0 && decode(c.raw, e.rec))
        {
            e.kind = Ending::Record;
            return e;
        }
        e.kind = Ending::NotCarriedOut;
        e.what = WIFEXITED(status)
               ? (WEXITSTATUS(status) == 0 ? std::string("a short record")
                                           : "exit status " + std::to_string(WEXITSTATUS(status)))
               : std::string("unknown end");
        return e;
    };

    auto settle = [&](Child& c, Ending& e, bool alone)
    {
        if (e.kind == Ending::NotCarriedOut)
        {
            if (alone || retried[c.index])
                throw PoolResourceFailure(
                    "EvaluationPool" + (opts_.who.empty() ? std::string() : " (" + opts_.who + ")")
                    + ": point " + std::to_string(c.index) + " of " + std::to_string(xs.size())
                    + " could not be carried out twice (" + e.what + "; "
                    + memAvailableText() + "); this is the machine, not the model, so the"
                    " point is not recorded as failed and the run stops");
            retried[c.index] = true;
            retryQueue.push_back(c.index);
            return;
        }
        EvalRecord r = e.rec;
        r.outcome = e.kind == Ending::Crashed ? PoolOutcome::Crashed
                  : e.kind == Ending::TimedOut ? PoolOutcome::TimedOut : PoolOutcome::Completed;
        if (e.kind != Ending::Record) { r.ok = false; }
        out[c.index] = std::move(r);
    };

    //  Read every live pipe to end of file, one reap at a time.
    auto pump = [&](bool alone)
    {
        std::vector<pollfd> pf(live.size());
        for (std::size_t i = 0; i < live.size(); ++i)
        { pf[i].fd = live[i].fd; pf[i].events = POLLIN; pf[i].revents = 0; }
        const int pr = ::poll(pf.data(), pf.size(), 200);
        if (pr < 0) { if (errno == EINTR) return; throw std::runtime_error("EvaluationPool: poll: " + errnoText(errno)); }
        std::vector<Child> keep;
        std::vector<std::pair<Child, Ending>> done;
        for (std::size_t i = 0; i < live.size(); ++i)
        {
            Child& c = live[i];
            bool eof = false;
            if (pf[i].revents & (POLLIN | POLLHUP | POLLERR))
            {
                char buf[65536];
                const ssize_t n = ::read(c.fd, buf, sizeof buf);
                if (n > 0) c.raw.append(buf, static_cast<std::size_t>(n));
                else if (n == 0) eof = true;
                else if (errno != EINTR && errno != EAGAIN) eof = true;
            }
            if (eof)
            {
                Ending e = finish(c);
                done.emplace_back(c, std::move(e));
            }
            else keep.push_back(std::move(c));
        }
        live = std::move(keep);
        for (auto& d : done) settle(d.first, d.second, alone);
    };

    auto drain = [&]() { while (!live.empty()) pump(false); };

    auto memoryAllows = [&]() -> bool
    {
        if (live.empty()) return true;               // always make progress
        const std::uint64_t m = memAvailableBytes();
        if (m == 0 || m >= kReserve + maxChildRss) return true;
        if (!memoryNoticed)
        {
            memoryNoticed = true;
            std::cerr << "[evaluation pool] " << (opts_.who.empty() ? "pool" : opts_.who)
                      << ": MemAvailable " << m / (1024ull * 1024) << " MB is under 2 GB plus"
                         " one child's measured size (" << maxChildRss / (1024ull * 1024)
                      << " MB); launching no further child until it frees (the results are"
                         " the same, only the wall clock changes).\n";
        }
        return false;
    };

    //  Run one point alone (the re-run of a point the machine removed).
    auto runAlone = [&](std::size_t index)
    {
        if (!launch(index))
            throw PoolResourceFailure(
                "EvaluationPool" + (opts_.who.empty() ? std::string() : " (" + opts_.who + ")")
                + ": point " + std::to_string(index) + " of " + std::to_string(xs.size())
                + " could not be carried out twice (fork: " + errnoText(errno) + "; "
                + memAvailableText() + "); this is the machine, not the model, so the"
                " point is not recorded as failed and the run stops");
        while (!live.empty()) pump(true);
    };

    while (!pending.empty() || !live.empty() || !retryQueue.empty())
    {
        if (!retryQueue.empty())
        {
            drain();                                  // the live children first
            while (!retryQueue.empty())
            {
                const std::size_t k = retryQueue.front();
                retryQueue.pop_front();
                runAlone(k);
            }
            continue;
        }
        while (!pending.empty() && live.size() < opts_.threads && memoryAllows())
        {
            const std::size_t k = pending.front();
            pending.pop_front();
            if (!launch(k))
            {
                const int e = errno;
                if (retried[k])
                    throw PoolResourceFailure(
                        "EvaluationPool" + (opts_.who.empty() ? std::string() : " (" + opts_.who + ")")
                        + ": point " + std::to_string(k) + " of " + std::to_string(xs.size())
                        + " could not be carried out twice (fork: " + errnoText(e) + "; "
                        + memAvailableText() + "); the point is not recorded as failed and"
                        " the run stops");
                retried[k] = true;
                retryQueue.push_back(k);
                break;
            }
        }
        if (!live.empty()) pump(false);
    }
    return out;
#endif
}

// ---------------------------------------------------------------- self-check --

void EvaluationPool::selfCheck()
{
    Options o;
    o.threads = 3;
    o.childThreadCap = 2;
    o.who = "self-check";
    EvaluationPool pool(o);
#ifndef CHOUPO_POOL_SERIAL_ONLY
    if (pool.forks())
    {
        // The parent builds its Jacobian count first: the child must still
        // report the cap, not the parent's number.
        (void)solver::jacobianThreads(100);
    }
#endif
    //  What the child must report: the per-child cap (2) where the machine
    //  allows at least that, else the machine's own lower rule (CHOUPO_THREADS=1,
    //  which bin/runTests sets on every pooled job, or a box with <= 3 CPUs).
    //  Read in the parent, before any fork; the cap's claim is "never ABOVE".
    const scalar expectedChildCap = static_cast<scalar>(
        std::min<std::size_t>(o.childThreadCap, solver::workerThreads(0, 100, "self-check")));
    const std::vector<sVector> xs = {{1.0}, {2.0}, {3.0}, {4.0}, {5.0}};
    auto body = [&](const sVector& x) -> EvalRecord
    {
        EvalRecord r;
        const int k = static_cast<int>(x[0]);
        if (k == 4 && pool.forks()) std::abort();
#ifndef CHOUPO_POOL_SERIAL_ONLY
        if (k <= 2) ::usleep(static_cast<useconds_t>((3 - k) * 30000));   // reverse order
#endif
        r.ok = true;
        r.f = x[0];
        if (k == 5)
            r.f = static_cast<scalar>(solver::workerThreads(0, 100, "self-check"));
        return r;
    };
    const auto rs = pool.run(xs, body);
    auto fail = [](const std::string& m) { throw std::runtime_error("EvaluationPool::selfCheck: " + m); };
    if (rs.size() != xs.size()) fail("wrong number of records");
    for (std::size_t k = 0; k < 3; ++k)
        if (!rs[k].ok || rs[k].f != xs[k][0]) fail("records not in list order");
    if (pool.forks())
    {
        if (rs[3].outcome != PoolOutcome::Crashed || rs[3].cause.find("SIGABRT") == std::string::npos)
            fail("abort() not reported as Crashed (SIGABRT)");
        if (!rs[4].ok || rs[4].f != expectedChildCap)
            fail("child thread cap is " + std::to_string(rs[4].f) + ", expected "
                 + std::to_string(expectedChildCap));
    }
}

} // namespace Choupo
