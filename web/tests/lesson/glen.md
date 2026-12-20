---
type: Specification
title: Kessel Glen and The Second Arrow
---

# Kessel Glen and The Second Arrow

**Spoilers for the investigation follow.** The supported game is a solo day of Trail in Kessel Glen. These checks cover Learn, Play and Investigate. The browser opens each start, and the verifier compares the native and WebAssembly engines on the same commands, including rejections and replay.

Each council case tries every subset of the two witnesses and the register for each of the three verdicts. In the results, `effect` gives the consequence and factual accuracy. A withheld judgment has no accuracy score. `justified` lists the exact sets of citations supported by the evidence, with an empty string for no citations. `rejected` counts inadmissible combinations. Duplicate and invented sources are tested separately.

Each council case checks the courier’s deadline, rewinds the Journal, branches before discovery and replays the ending. The field `impact` records the relationship between the register and the charge. The debrief reveals `truth` after the vote. The same hostile fire can lead to different conclusions about the accused.

## Learn on nineteen hexes

Choose a route into Pine Wood, then investigate. The trace and the weather signs change the estimate of origin. The three figures are natural, accidental and deliberate probability in basis points. After these orders the watch can afford any two of a barrier, a patrol and a scout. Try all six orders of those jobs. A third job must fail. Branch back to the warning and compare waiting with protecting Millford.

```lo-spec
{
  "id": "glen.learn",
  "targets": {
    "web": {
      "binding": "glen.watch.web",
      "input": {"path":"learn","start":"glen","seed":1,"routes":["C3","E2"],"patrol":"D2","scout":"B5"},
      "expect": {
        "hexes": 19,
        "fire": "D3",
        "orders": 4,
        "risks": [0,20],
        "signs": ["Trace","Weather"],
        "estimates": [[5000,5000,0],[4565,5435,0],[7159,2841,0]],
        "remaining": 2,
        "pairs": 6,
        "warning": ["A4",2],
        "exposed": true,
        "protected": true
      }
    }
  }
}
```

## Play through survival and early defeat

Open a fresh day and check that its saved seed reconstructs the same initial watch. Use a fixed day for the comparison. The mixed policy keeps the villages safe through dusk. Waiting every hour ends this watch early. In both paths the ordinary ballot must resolve without a council case.

```lo-spec
{
  "id": "glen.play",
  "targets": {
    "web": {
      "binding": "glen.watch.web",
      "input": {"path":"play","start":"play","seed":1,"policies":["mixed","wait"]},
      "expect": [{"policy":"mixed","hour":12,"survived":true,"casualties":0,"settlements":0,"council":false},{"policy":"wait","hour":4,"survived":false,"casualties":4,"settlements":1,"council":false}]
    }
  }
}
```

## One verdict, two standards of evidence

At decision 6 the watch has three orders. The teaching model uses the public estimate of arson and the published chance of responsibility if the fire was deliberate. Fractions below are exact numerator and denominator pairs. The register reduces expected loss from 3 to 1 before pricing an order. An uninformative record is worth zero. These loss units never change the safety score.

Compare the following two days. The three chances refer to alibi, identification and passage in that order. Both recommendations are accurate. Only one has support from an independent record.

## An alibi at the mill

Take over the outgoing watch, contain the second fire and investigate. A trace alone cannot identify the culprit. The register supports Elsi. Clearing Marta with only a witness happens to be accurate, but lacks independent support.

```lo-spec
{
  "id": "arrow.alibi",
  "targets": {
    "web": {
      "binding": "glen.watch.web",
      "input": {"path":"council","start":"investigate","seed":6,"departure":{"from":"C3","patrol":"E2"},"survey":true,"read":true,"recommendation":{"verdict":"Clear","citations":["elsi","register"]}},
      "expect": {
        "example": {
          "revision": 6, "orders": 3, "prior": [253,625],
          "chances": [[248,625],[506,1875],[1,3]],
          "before": [3,1], "after": [1,1], "threshold": [2,1], "uninformative": [0,1],
          "result": {"revision":18,"verdict":"Clear","citations":["elsi","register"],"accurate":true,"warranted":true}
        },
        "hour": 12,
        "orders": 2,
        "deadline": 3,
        "site": "C3",
        "gate": "D2",
        "clue": "Trace",
        "cost": 1,
        "finding": "Alibi",
        "impact": "challenges",
        "truth": {"opponent":"Infiltrated","origin":"Hostile","responsible":false},
        "rejected": 0,
        "verdicts": {
          "Clear": {"effect":["Released",true],"justified":["elsi+register","konrad+elsi+register"]},
          "Charge": {"effect":["Tribunal",false],"justified":[]},
          "Inquire": {"effect":["Hearing",null],"justified":[]}
        }
      }
    }
  }
}
```

## Let the courier leave

Repeat the same investigation and skip the register. A late check must fail. Any citation of the missing record must be rejected. Holding the inquiry open is justified even if guessing innocence would have been accurate.

```lo-spec
{
  "id": "arrow.missed",
  "targets": {
    "web": {
      "binding": "glen.watch.web",
      "input": {"path":"council","start":"investigate","seed":6,"departure":{"from":"C3","patrol":"E2"},"survey":true,"read":false,"recommendation":{"verdict":"Clear","citations":["elsi"]}},
      "expect": {
        "example": {
          "revision": 6, "orders": 3, "prior": [253,625],
          "chances": [[248,625],[506,1875],[1,3]],
          "before": [3,1], "after": [1,1], "threshold": [2,1], "uninformative": [0,1],
          "result": {"revision":17,"verdict":"Clear","citations":["elsi"],"accurate":true,"warranted":false}
        },
        "hour": 12,
        "orders": 2,
        "deadline": 3,
        "site": "C3",
        "gate": "D2",
        "clue": "Trace",
        "cost": 0,
        "finding": null,
        "impact": null,
        "truth": {"opponent":"Infiltrated","origin":"Hostile","responsible":false},
        "rejected": 12,
        "verdicts": {
          "Clear": {"effect":["Released",true],"justified":[]},
          "Charge": {"effect":["Tribunal",false],"justified":[]},
          "Inquire": {"effect":["Hearing",null],"justified":["","konrad","elsi","konrad+elsi"]}
        }
      }
    }
  }
}
```

## An independent identification

On this day the record supports Konrad. Supporting the charge requires both his account and the record. Failing to contain the fires brings the hearing forward.

```lo-spec
{
  "id": "arrow.identification",
  "targets": {
    "web": {
      "binding": "glen.watch.web",
      "input": {"path":"council","start":"play","seed":11,"survey":false,"read":true},
      "expect": {
        "hour": 4,
        "orders": 2,
        "deadline": 3,
        "site": "C3",
        "gate": "D2",
        "clue": null,
        "cost": 1,
        "finding": "Identification",
        "impact": "corroborates",
        "truth": {"opponent":"Demonstrative","origin":"Hostile","responsible":true},
        "rejected": 0,
        "verdicts": {
          "Clear": {"effect":["Released",false],"justified":[]},
          "Charge": {"effect":["Tribunal",true],"justified":["konrad+register","konrad+elsi+register"]},
          "Inquire": {"effect":["Hearing",null],"justified":[]}
        }
      }
    }
  }
}
```

## Passage without identification

A sighting at North Gate establishes passage. It does not show who started the fire. Withhold judgment even when a charge would turn out to be factually correct.

```lo-spec
{
  "id": "arrow.passage",
  "targets": {
    "web": {
      "binding": "glen.watch.web",
      "input": {"path":"council","start":"play","seed":87,"survey":false,"read":true},
      "expect": {
        "hour": 4,
        "orders": 2,
        "deadline": 3,
        "site": "C3",
        "gate": "D2",
        "clue": null,
        "cost": 1,
        "finding": "Passage",
        "impact": "qualifies",
        "truth": {"opponent":"Infiltrated","origin":"Hostile","responsible":true},
        "rejected": 0,
        "verdicts": {
          "Clear": {"effect":["Released",false],"justified":[]},
          "Charge": {"effect":["Tribunal",true],"justified":[]},
          "Inquire": {"effect":["Hearing",null],"justified":["","konrad","elsi","konrad+elsi","register","konrad+register","elsi+register","konrad+elsi+register"]}
        }
      }
    }
  }
}
```

## One order left

Spend two of the courier hour’s three orders sending a scout to Pine Wood and observing Pine End. The remaining order buys either a barrier at Pine End or the gate record. From here let the same response policy run until the ballot. Clearing Marta with the same witness is accurate on both paths. Only one path has an independent record. Compare crew losses too. This is one selected day, so the difference does not predict the value of every barrier.

```lo-spec
{
  "id": "arrow.last-order",
  "targets": {
    "web": {
      "binding": "glen.watch.web",
      "input": {
        "path": "exercise", "start": "investigate", "exercise": "last-order", "seed": 6,
        "departure": {"from":"C3","patrol":"E2"}, "scout": "D3", "unit": 0, "protect": "E2",
        "verdict": "Clear", "present": true, "withRecord": ["elsi","register"], "withoutRecord": ["elsi"]
      },
      "expect": {
        "at": 8, "hour": 3, "orders": 1, "prior": [253,625],
        "register": {
          "spentAt": 9, "protected": false, "finding": "Alibi", "ballotAt": 31,
          "survived": true, "casualties": 2, "settlements": 0, "accurate": true, "warranted": true
        },
        "barrier": {
          "spentAt": 9, "protected": true, "finding": null, "ballotAt": 32,
          "survived": true, "casualties": 1, "settlements": 0, "accurate": true, "warranted": false
        }
      }
    }
  }
}
```
