"""One palette for everything: June, about 8 in the morning. Warm light, blue-violet shade."""
PAL = {
    # ground: name -> (lit, in shadow)
    'road': ('#9b8f8c', '#6d6580'), 'road2': ('#a3978f', '#746b84'), 'road3': ('#938786', '#675f7b'),
    'star': ('#8d8285', '#645c7a'), 'star2': ('#958a8a', '#6a627e'),
    'line': ('#f3e9cf', '#a79bb0'), 'gutter': ('#857a7f', '#5c5474'),
    'pave': ('#dcc79d', '#968aa0'), 'pave2': ('#d3bb90', '#8d8199'), 'pave3': ('#e6d3ab', '#a094a8'), 'kerb': ('#f0e2c0', '#aa9eb2'),
    'plaza': ('#cfbfa6', '#8b82a0'), 'plaza2': ('#c2b09a', '#817897'), 'plaza3': ('#dccdb2', '#978eaa'),
    'grass': ('#a3ac52', '#56726a'), 'grass2': ('#93a04d', '#4d6a66'), 'hedge': ('#6f8a45', '#3f5c5c'),
    # solids
    'st1': '#fff1cd', 'st2': '#f3d9a6', 'st3': '#dfbb88', 'st4': '#bf9678', 'st5': '#94707a', 'st6': '#6a5474', 'st7': '#463b5e',
    'zn1': '#bcc6cf', 'zn2': '#97a6b8', 'zn3': '#74849f', 'zn4': '#566384', 'zn5': '#3e4568',
    'gl1': '#ffe6a0', 'gl2': '#7d90aa', 'gl3': '#4d5a7e', 'gl4': '#343a5c',
    'br1': '#d98a5c', 'br2': '#a85a50',
    'gr1': '#d5d067', 'gr2': '#a9b850', 'gr3': '#7b9a4a', 'gr4': '#517a4c', 'gr5': '#355a50', 'gr6': '#274151', 'tk': '#6b4c4c',
    'ink': '#2b2640',
    # vehicles: light, middle, dark
    'wh1': '#fffaf0', 'wh2': '#dcd6dc', 'wh3': '#a9a2ba', 'sv1': '#c9ccd6', 'sv2': '#969bb0', 'sv3': '#666a88',
    'bk1': '#6f6a86', 'bk2': '#48435f', 'bk3': '#2f2a45', 'bu1': '#6f9fd8', 'bu2': '#3f6cb4', 'bu3': '#2e4580',
    'rd1': '#ef6f57', 'rd2': '#c23f46', 'rd3': '#822c48', 'gn1': '#7fc3a0', 'gn2': '#3f8f7c', 'gn3': '#2a5f62',
    'ws1': '#b9d3e6', 'ws2': '#5a6f96', 'tail': '#ff3b30', 'lamp': '#fff3b8', 'skin': '#e2a27c',
}
def rgb(h): return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
def flat():
    out = []
    for v in PAL.values():
        for c in (v if isinstance(v, tuple) else (v,)):
            if c not in out: out.append(c)
    return out
