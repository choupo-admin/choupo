"""Extract benzene+water binary mutual-solubility series from ThermoML article files.
usage: lle_extract.py article.xml
Prints, per PureOrMixtureData block: which component, phase label, (T, x_component) rows.
"""
import sys
import xml.etree.ElementTree as ET

B = "UHOVQNZJYSORNB"
W = "XLYOFNOQVPJJNP"


def L(t):
    return t.rsplit('}', 1)[-1]


def kids(e, name):
    return [c for c in e if L(c.tag) == name]


def first(e, name):
    for c in e.iter():
        if L(c.tag) == name:
            return c
    return None


def blocks(path):
    r = ET.parse(path).getroot()
    comp = {}
    for c in r.iter():
        if L(c.tag) == 'Compound':
            k = first(c, 'sStandardInChIKey')
            o = first(c, 'nOrgNum')
            comp[o.text] = k.text if k is not None else ''
    out = []
    for d in r.iter():
        if L(d.tag) != 'PureOrMixtureData':
            continue
        ids = [first(c, 'nOrgNum').text for c in kids(d, 'Component')]
        keys = [comp.get(i, '')[:14] for i in ids]
        if sorted(keys) != sorted([B, W]):
            continue
        props = {}
        for p in kids(d, 'Property'):
            n = int(first(p, 'nPropNumber').text)
            name = first(p, 'ePropName').text
            reg = first(first(p, 'Property-MethodID'), 'nOrgNum')
            ph = first(p, 'ePropPhase')
            props[n] = (name, comp[reg.text][:14] if reg is not None else None, ph.text if ph is not None else None)
        vars_ = {}
        for v in kids(d, 'Variable'):
            n = int(first(v, 'nVarNumber').text)
            t = [c.tag for c in first(v, 'VariableType')][0]
            vars_[n] = L(t)
        rows = []
        for nv in kids(d, 'NumValues'):
            T = None
            P = None
            for vv in kids(nv, 'VariableValue'):
                n = int(first(vv, 'nVarNumber').text)
                val = float(first(vv, 'nVarValue').text)
                if vars_[n] == 'eTemperature':
                    T = val
                elif vars_[n] == 'ePressure':
                    P = val
            for pv in kids(nv, 'PropertyValue'):
                n = int(first(pv, 'nPropNumber').text)
                val = float(first(pv, 'nPropValue').text)
                u = first(pv, 'nCombExpandUncertValue')
                rows.append((props[n], T, P, val, float(u.text) if u is not None else None))
        out.append(rows)
    return out


if __name__ == '__main__':
    for rows in blocks(sys.argv[1]):
        for r in rows:
            print(r)
        print('--')
