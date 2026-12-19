---
locale: en
rules_versions: [4]
example:
  id: valley-opening
  inputs: {pack: valley, mode: solo, scenario: trail, seed: 4}
type: Guide
title: An approach to I3
properties: [publicPreview, isolatedPractice, oneOrder]
verification: [bombadil]
description: Compare two approaches to the same fire in a separate Solo game.
---
# An approach to I3

Play the first hour of Trail in Val d’Arven with practice seed 4. A fire at I3 has intensity two. You have four orders. Before you spend one, decide whether to risk a missed shot or expose a responder.

## Compare the previews

Select [Close](actions/close.md) and keep the head scout selected. Compare the approaches from H3 and I2. Which one gives the lower injury risk? Now select [Ranged](actions/ranged.md) and check the chance of clearing the whole fire in one order.

## Try the other choice

Commit one order. Open **Timeline**, go back to decision zero and choose **Branch from here**. Try another response and compare your remaining supplies. The two games stay available under **Tell** in the practice tab.

## Check your answer

```lo-spec-table
{"operation":"close.preview","category":"success","targets":{"web":"close.preview.web"}}
```

| id | input/seed | input/approach | expect/rust | expect/browser | expect/ordersSpent | expect/journalEntries |
| --- | --- | --- | --- | --- | --- | --- |
| close.h3 | 4 | "H3" | 10 | 10 | 0 | 0 |
| close.i2 | 4 | "I2" | 30 | 30 | 0 | 0 |
