import asyncio, sys, tempfile, collections
sys.path[:0] = [sys.argv[1], 'server/tests']
from pathlib import Path
from unscriptia.config import Config
from unscriptia.store.db import Store
from unscriptia.models.gateway import Gateway
from unscriptia.world.engine import Engine
from conftest import live
import unscriptia; assert sys.argv[1].split('/')[-1] in unscriptia.__path__[0].replace(chr(92), '/').split('/')
seed = int(sys.argv[2]); c = Config(data=Path(tempfile.mkdtemp(dir='.cache'))); st = Store(c.data, 'x'); st.db.execute('PRAGMA synchronous=OFF'); e = Engine(st, Gateway(st, c), c, seed)
for i in range(7): e.add_agent(f"Asha Test{i}", ["A witty baker.", "A stubborn captain.", "A shy poet.", "A proud mechanic."][i % 4], i, "u_x")
for _ in range(7): asyncio.run(live(e, 14400))
f = [x for x in st.events() if x['type'] == 'act' and x['data']['kind'] == 'faint']; who = collections.Counter(x.get('agent') or x.get('who') for x in f)
for x in f if len(sys.argv) > 3 else ():
    if (x.get('agent') or x.get('who')) == sys.argv[3]:
        prev = [y for y in st.events() if (y.get('agent') or y.get('who')) == sys.argv[3] and y['type'] in ('walk', 'act', 'money') and y['id'] < x['id']][-9:]
        print('--', round(x.get('t', 0)), [(round(y.get('t', 0)), y['type'], y['data'].get('label') or (y['data'].get('why'), y['data'].get('amount')), y['data'].get('by')) for y in prev])
print(sys.argv[1][-6:], 'seed', seed, 'faints', len(f), dict(who), flush=True); st.close()
