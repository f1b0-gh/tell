---
type: Scene
id: glen-crossing
title: The empty ferry
scenario: trail
location: Millford
actors: [ferryman, porter, baker]
---

# The empty ferry

```story-graph
[
  {"id":"desertion","when":"reported","kind":"allegation","at":"landing","links":[["same_case_as","$case"]]},
  {"id":"porter","when":"reported","kind":"evidence","at":"landing","links":[["corroborates","desertion"]]},
  {"id":"baker","when":"reported","kind":"evidence","at":"quay","links":[["challenges","desertion"]]},
  {"id":"manifest","when":{"finding":"Rescue"},"kind":"evidence","at":"quay","links":[["corroborates","baker"],["challenges","desertion"]]},
  {"id":"return","when":{"verdict":"Restore"},"kind":"disclosure","at":"landing","links":[["challenges","desertion"]]}
]
```

## desertion

The reeve accuses the ferryman of abandoning the Millford crossing during the alarm.

## porter

The porter heard the bell and found the ferry gone.

## baker

The baker saw a boat taking children to the far bank.

## manifest

The schoolmaster signed for eight children delivered safely by ferry at the second bell.

## return

The council returns the ferryman’s oar.
