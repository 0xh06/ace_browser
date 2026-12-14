# How it works

Deep mode: what the site's JavaScript is made of and what its start page did while we watched.

## Its JavaScript

Analysed 9 script(s) from https://zen-browser.app/: 7 module(s), 1 endpoint(s), 0 route(s).

Evidence ev_11863106741889b4b81ce9e6ae51684e24242ea62103e17a613042463413eb62.

```json
{
  "api_operations": [],
  "app_kind": "unknown",
  "bundlers": [],
  "dialogs": [],
  "edges": [
    {
      "from": "event:zen-browser.app/_astro/Features.astro_astro_type_script_index_0_lang.DqpZavYZ.js#e:click",
      "kind": "handled-by",
      "to": "fn:zen-browser.app/_astro/Features.astro_astro_type_script_index_0_lang.DqpZavYZ.js#o@1"
    },
    {
      "from": "event:zen-browser.app/_astro/stagger.CVuY1k6a.js#n:visibilitychange",
      "kind": "handled-by",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#n.addEventListener(visibilitychange)@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/scroll.CZgWIe_h.js#<class>.constructor@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/scroll.CZgWIe_h.js#H@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/scroll.CZgWIe_h.js#<class>.constructor@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/scroll.CZgWIe_h.js#L@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/scroll.CZgWIe_h.js#<class>.debug@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/scroll.CZgWIe_h.js#C@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/scroll.CZgWIe_h.js#<class>.debug@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/scroll.CZgWIe_h.js#F@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/scroll.CZgWIe_h.js#<class>.debug@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/scroll.CZgWIe_h.js#I@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/scroll.CZgWIe_h.js#<class>.debug@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/scroll.CZgWIe_h.js#b@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/scroll.CZgWIe_h.js#<class>.debug@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/scroll.CZgWIe_h.js#x@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/scroll.CZgWIe_h.js#<class>.link@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/scroll.CZgWIe_h.js#G@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/scroll.CZgWIe_h.js#<class>.refresh@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/scroll.CZgWIe_h.js#z@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/scroll.CZgWIe_h.js#<class>.updateBounds@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/scroll.CZgWIe_h.js#F@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/scroll.CZgWIe_h.js#<class>.updateBounds@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/scroll.CZgWIe_h.js#I@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/scroll.CZgWIe_h.js#<class>.updateBounds@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/scroll.CZgWIe_h.js#W@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/scroll.CZgWIe_h.js#<class>.updateWindowBounds@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/scroll.CZgWIe_h.js#R@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/scroll.CZgWIe_h.js#W@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/scroll.CZgWIe_h.js#U@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.cancel@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#K@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.constructor@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Ae@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.constructor@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#B@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.constructor@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Be@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.constructor@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Ee@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.constructor@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#G@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.constructor@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#I@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.constructor@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#J@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.constructor@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Je@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.constructor@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#K@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.constructor@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Le@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.constructor@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Re@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.constructor@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Se@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.constructor@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Ue@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.constructor@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Ve@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.constructor@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Vt@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.constructor@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#W@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.constructor@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#We@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.constructor@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#_t@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.constructor@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#at@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.constructor@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#bt@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.constructor@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#ct@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.constructor@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#ie@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.constructor@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#jt@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.constructor@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#ne@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.constructor@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#q@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.constructor@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#re@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.constructor@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#st@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.constructor@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#te@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.constructor@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#ue@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.constructor@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#we@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.constructor@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#z@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.currentIteration@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#U@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.currentTime@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#U@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.currentTime@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#W@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.init@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#B@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.init@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Ke@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.iterationCurrentTime@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#U@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.iterationCurrentTime@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#W@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.iterationProgress@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#U@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.iterationProgress@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#W@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.pause@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#rt@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.progress@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#U@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.progress@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#W@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.refresh@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#K@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.reset@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#K@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.reset@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Ke@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.reset@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#dt@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.reset@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#ut@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.resume@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Ee@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.resume@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#K@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.resume@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Ke@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.revert@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Ke@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.revert@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Ye@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.seek@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Ke@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.seek@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#dt@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.speed@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#K@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.stretch@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Ce@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.stretch@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#K@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.update@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Ke@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.update@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Te@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#<class>.update@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Ze.update@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Be@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Ae@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Be@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#B@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Be@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#De@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Be@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Re@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Be@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#ze@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Ce@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Se@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Ce@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#W@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#De@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#B@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#De@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#I@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Ee@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#n@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Et.Elastic@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#U@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Fe@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Me@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Fe@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Pe@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Fe@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#ce@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Fe@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#je@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Fe@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#oe@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Fe@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#se@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Ge@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#I@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Ge@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Oe@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Ge@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#U@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Ge@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#W@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Ge@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#We@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Ge@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#xe@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Gt@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#B@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Gt@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Ve@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Gt@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Wt@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Gt@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#ie@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Gt@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#z@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#J@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Fe@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#J@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#le@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Je@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#F@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Je@1",
      "kind": "calls",
      "to": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#ae@1"
    },
    {
      "from": "fn:zen-browser.app/_astro/stagger.CVuY1k6a.js#Ke@1",
      "ki
```

## Ten seconds of it

Watched https://zen-browser.app/ for 10000ms: 0 request outline(s), 91 console entr(y/ies).

Evidence ev_b9b8601dc69d162218abb31b63a485160e07b06360cbfebf1d3170dfb171c451.

```json
{
  "accessibility": null,
  "console": {
    "count": 91,
    "entries": [
      {
        "level": "log",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "console-api"
      },
      {
        "level": "warning",
        "source": "other"
      },
      {
        "level": "warning",
        "source": "other"
      },
      {
        "level": "warning",
        "source": "other"
      },
      {
        "level": "warning",
        "source": "other"
      },
      {
        "level": "warning",
        "source": "javascript"
      },
      {
        "level": "warning",
        "source": "javascript"
      },
      {
        "level": "warning",
        "source": "javascript"
      },
      {
        "level": "warning",
        "source": "javascript"
      },
      {
        "level": "warning",
        "source": "javascript"
      },
      {
        "level": "warning",
        "source": "javascript"
      },
      {
        "level": "warning",
        "source": "javascript"
      },
      {
        "level": "warning",
        "source": "javascript"
      }
    ],
    "has_text": false
  },
  "dialogs": [],
  "dom": {
    "attribute_names": [
      "alt",
      "aria-expanded",
      "aria-hidden",
      "aria-label",
      "aria-labelledby",
      "autoplay",
      "charset",
      "class",
      "clip-rule",
      "content",
      "crossorigin",
      "d",
      "data-active",
      "data-astro-cid-ba372snk",
      "data-astro-cid-c75fxstf",
      "data-astro-cid-cognygiv",
      "data-astro-cid-ekguhzzh",
      "data-cf-beacon",
      "data-cfasync",
      "data-descriptions",
      "data-feature-key",
      "data-icon",
      "data-index",
      "data-prefix",
      "data-theme",
      "decoding",
      "easing",
      "fill",
      "fill-rule",
      "for",
      "height",
      "href",
      "id",
      "integrity",
      "lang",
      "loading",
      "loop",
      "muted",
      "name",
      "playsinline",
      "points",
      "poster",
      "preload",
      "property",
      "rel",
      "role",
      "src",
      "stroke",
      "stroke-linecap",
      "stroke-linejoin",
      "stroke-width",
      "style",
      "target",
      "title",
      "type",
      "viewbox",
      "width",
      "x1",
      "x2",
      "xmlns",
      "y1",
      "y2"
    ],
    "elements_by_name": {
      "a": 49,
      "b": 5,
      "body": 1,
      "br": 2,
      "button": 8,
      "div": 58,
      "footer": 1,
      "h1": 1,
      "h2": 5,
      "h3": 1,
      "head": 1,
      "header": 1,
      "html": 1,
      "img": 4,
      "input": 1,
      "label": 3,
      "li": 32,
      "line": 1,
      "link": 6,
      "main": 1,
      "menu": 2,
      "meta": 11,
      "nav": 5,
      "p": 16,
      "path": 36,
      "polyline": 1,
      "script": 10,
      "section": 10,
      "source": 10,
      "span": 22,
      "style": 1,
      "svg": 27,
      "title": 1,
      "ul": 8,
      "video": 5
    },
    "text_nodes": 96,
    "total_nodes": 461,
    "truncated": false
  },
  "dropped_events": 0,
  "frame_origins": [
    "https://zen-browser.app"
  ],
  "network": {
    "request_count": 0,
    "requests": []
  },
  "origin": "https://zen-browser.app/",
  "resources": [
    {
      "mime_type": "image/webp",
      "type": "Image",
      "url": "https://zen-browser.app/_astro/ComImage.DV0rTSHO_Z1aH5BP.webp"
    },
    {
      "mime_type": "image/webp",
      "type": "Image",
      "url": "https://zen-browser.app/media/compact-mode/poster.webp"
    },
    {
      "mime_type": "font/woff2",
      "type": "Font",
      "url": "https://zen-browser.app/_astro/bricolage-grotesque-latin-400-normal.A6LyuA6R.woff2"
    },
    {
      "mime_type": "font/woff2",
      "type": "Font",
      "url": "https://zen-browser.app/fonts/JunicodeVF-Roman-subset.woff2"
    },
    {
      "mime_type": "font/woff2",
      "type": "Font",
      "url": "https://zen-browser.app/fonts/JunicodeVF-Italic-subset.woff2"
    },
    {
      "mime_type": "image/webp",
      "type": "Image",
      "url": "https://zen-browser.app/media/hero-video/poster.webp"
    },
    {
      "mime_type": "image/webp",
      "type": "Image",
      "url": "https://zen-browser.app/media/split-views/poster.webp"
    },
    {
      "mime_type": "font/woff2",
      "type": "Font",
      "url": "https://zen-browser.app/_astro/bricolage-grotesque-latin-500-normal.DEDBoLFO.woff2"
    },
    {
      "mime_type": "image/webp",
      "type": "Image",
      "url": "https://zen-browser.app/media/workspaces/poster.webp"
    },
    {
      "mime_type": "font/woff2",
      "type": "Font",
      "url": "https://zen-browser.app/_astro/bricolage-grotesque-latin-600-normal.nxTgbNFE.woff2"
    },
    {
      "mime_type": "image/webp",
      "type": "Image",
      "url": "https://zen-browser.app/media/glance/poster.webp"
    }
  ],
  "scripts": [
    {
      "length": 459,
      "source_map_url": null,
      "url": "https://zen-browser.app/"
    },
    {
      "length": 31853,
      "source_map_url": null,
      "url": "https://static.cloudflareinsights.com/beacon.min.js/vce701823e78c4301a35b7e07294d87301792088814092"
    },
    {
      "length": 12332,
      "source_map_url": null,
      "url": "https://zen-browser.app/cdn-cgi/scripts/7d0fa10a/cloudflare-static/rocket-loader.min.js"
    },
    {
      "length": 450,
      "source_map_url": null,
      "url": "https://zen-browser.app/_astro/Hero.astro_astro_type_script_index_0_lang.M1_nhYlR.js"
    },
    {
      "length": 13049,
      "source_map_url": null,
      "url": "https://zen-browser.app/_astro/scroll.CZgWIe_h.js"
    },
    {
      "length": 33482,
      "source_map_url": null,
      "url": "https://zen-browser.app/_astro/stagger.CVuY1k6a.js"
    },
    {
      "length": 1269,
      "source_map_url": null,
      "url": "https://zen-browser.app/_astro/Features.astro_astro_type_script_index_0_lang.DqpZavYZ.js"
    },
    {
      "length": 401,
      "source_map_url": null,
      "url": "https://zen-browser.app/_astro/Sponsors.astro_astro_type_script_index_0_lang.DjNwPZ7P.js"
    },
    {
      "length": 424,
      "source_map_url": null,
      "url": "https://zen-browser.app/_astro/Community.astro_astro_type_script_index_0_lang.C-S-v2r2.js"
    }
  ],
  "scripts_truncated": false,
  "secret_redactions": 0,
  "storage_keys": null,
  "watch_ms": 10000,
  "websockets": {
    "connections": [],
    "frames": []
  }
}
```

## A recording of its traffic

capture/original.har holds 33 request(s) and the answers the site gave while we watched: a stand-in backend built from it (web_standin_build) answers your front end the way the original did.
