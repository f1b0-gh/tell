---
type: Scene
id: millford-inquiry
title: The Second Arrow
scenario: trail
location: Millford
actors: [marta-millford, konrad, elsi]
---

# The Second Arrow

```story-graph
[
  {"id":"charge", "when":"reported", "kind":"allegation", "at":"site",
   "links":[["same_case_as","$case"]]},
  {"id":"konrad", "when":"reported", "kind":"evidence", "at":"site",
   "links":[["qualifies","charge"]]},
  {"id":"elsi", "when":"reported", "kind":"evidence", "at":"mill",
   "links":[["challenges","charge"],["challenges","konrad"]]},
  {"id":"register", "when":{"finding":"Alibi"}, "paragraph":"alibi", "kind":"evidence", "at":"gate",
   "links":[["challenges","charge"],["challenges","konrad"],["corroborates","elsi"]]},
  {"id":"register", "when":{"finding":"Identification"}, "paragraph":"identification", "kind":"evidence", "at":"gate",
   "links":[["corroborates","charge"],["challenges","elsi"],["corroborates","konrad"]]},
  {"id":"register", "when":{"finding":"Passage"}, "paragraph":"passage", "kind":"evidence", "at":"gate",
   "links":[["qualifies","charge"]]},
  {"id":"council", "when":{"verdict":"Clear"}, "paragraph":"released", "kind":"disclosure", "at":"mill",
   "links":[["qualifies","charge"]]},
  {"id":"council", "when":{"verdict":"Inquire"}, "paragraph":"hearing", "kind":"disclosure", "at":"mill",
   "links":[["qualifies","charge"]]},
  {"id":"council", "when":{"verdict":"Charge"}, "paragraph":"tribunal", "kind":"disclosure", "at":"mill",
   "links":[["qualifies","charge"]]}
]
```

## charge

Marta, the miller’s daughter, hid Tell’s son after the apple shot. Gessler accuses her of setting the Watchtower fire.

## konrad

Konrad, the watchman, says he saw Marta put a torch to the tower steps as the first bell rang.

## elsi

Elsi, the ferry keeper, says Marta was with her in Millford throughout the first bell. The tower is a full hour’s walk away.

## alibi

The inspector’s signed tally puts Marta at the mill throughout the bell. It confirms Elsi’s account. The tower was too far away.

## identification

The gate guard also saw Marta light the steps. His entry predates the charge. The ferry log puts Elsi across the river.

## passage

Marta passed North Gate before the bell. The next page is missing. Nobody there recorded where she went or what she did.

## released

The council drops the charge. Marta goes home to Millford.

## hearing

The council names no culprit. Marta remains under suspicion and one watch officer stays for a hearing.

## tribunal

The council backs Gessler’s charge. The bailiff takes Marta to the tribunal.
