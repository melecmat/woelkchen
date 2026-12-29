"""Recorded answers for web.py, borrowed from ui.py."""
import re
s=open('tools/test/ui.py').read(); a=s.index('def run(pw'); head=s[:a].replace('sys.argv[1]',"'/tmp/shots'").replace('8124','8125')
G={'case':{}}; exec(compile(head,'ui_head','exec'),G)
NOMI={'address':{'village':'Znojmo','state':'Jihomoravský kraj','country':'Česko','country_code':'cz'}}
import json; from urllib.parse import urlparse
now=G['RVNOW']; h=G['handler']({'now':now})
def answer(route):
    if 'nominatim' in route.request.url: return route.fulfill(status=200,content_type='application/json',headers={'access-control-allow-origin':'*'},body=json.dumps(NOMI))
    return h(route)
