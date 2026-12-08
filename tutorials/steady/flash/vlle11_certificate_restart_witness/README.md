# vlle11_certificate_restart_witness -- the certificate restarts the search

Three synthetic components (as `vlle03_audit_artificial`) at 333.15 K, 1 bar,
feed 44.023 / 5.683 / 50.295 kmol/h, `model gibbsMinimisation;`.

* `certifyLiquids no;` (the search alone): a spurious three-phase answer,
  liquid alpha 0.000109 of the feed, published at exit 0.
* Default (C655 slice 1b): the certificate calls that liquid UNSTABLE at
  y = (0.125, 0.375, 0.5), tm -2.36e-2; the flash restarts from that point on
  the stability-driven route (announced: the case declares gibbsMinimisation)
  and publishes V/F 0.2549, alpha 0.7009 (0.6197, 0.0359, 0.3444), beta 0.0442
  (0.0359, 0.6197, 0.3444), proven stable (1955 boxes).

Without the restart (slice 1a) this feed was refused.  No `expected` file yet.
