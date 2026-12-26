# the test copy: other port, other data, only the built-in fake AI
cd /d/Projects/unscriptia && UNSCRIPTIA_ADMIN_KEY="$(cat .cache/test-admin.key)" UNSCRIPTIA_DATA=.cache/m5 UNSCRIPTIA_PORT=8015 UNSCRIPTIA_START_HOUR=9.5 UNSCRIPTIA_SIGNUPS_PER_IP_DAY=999 PYTHONUTF8=1 exec .venv/Scripts/python run.py > .cache/server5.log 2>&1
