"""Small hand-scored cases for the private simulation analysis."""

import unittest

import analyze


def game(policy, score=None):
    key = dict(version=2, scenario="Trail", pack="valley", seed=1, policy=policy)
    if score is None:
        score = dict(casualties=0, survived=True, settlements=0, loss=1, correct=1)
    return [
        dict(
            **key,
            kind="decision",
            step=0,
            orders=1,
            hour=2,
            paid=1,
            weak=1,
            command={"Patrol": 2},
            zone=2,
            alternative={"Prevent": 0},
            alternative_zone=0,
        ),
        dict(
            **key,
            kind="decision",
            step=1,
            orders=0,
            hour=12,
            paid=1,
            weak=1,
            command={"Ballot": {}},
            zone=None,
        ),
        dict(
            **key,
            kind="game",
            digest="abc",
            score=score,
            replayed=True,
            commands=2,
            cases=[{"clue": "Trace"}],
            origin_brier=[5],
            present=True,
        ),
    ]


class Analyze(unittest.TestCase):
    def setUp(self):
        self.rows = game("mixed") + game("blind") + game("saved")

    def test_incomplete_or_unmatched(self):
        for rows in [
            self.rows[:-3],
            self.rows + game("mixed"),
            self.rows[:-1] + [dict(self.rows[-1], version=3)],
            self.rows[2:],
            self.rows[:-1],
            self.rows[:-1] + [dict(self.rows[-1], digest="moved")],
            self.rows[:-1] + [dict(self.rows[-1], replayed=False)],
        ]:
            with self.subTest(rows=rows), self.assertRaises(ValueError):
                analyze.matched(rows, range(1, 2))
        with self.assertRaises(ValueError):
            analyze.matched(self.rows, range(1, 3))

    def test_flare_counts_are_separate_from_warnings_and_v2(self):
        day = analyze.matched(self.rows, range(1, 2))["mixed"][0]
        day.update(
            exposed=0, spread=3, unused=0, later_orders=1, unresolved=0,
            first_clue=2, later_windows=2, presence_brier=0, active=True, hypothesis=True,
        )
        self.assertNotIn("warnings", analyze.summary([day]))
        first = dict(day, version=3, warnings=2, blocked=0, flared=1)
        second = dict(day, version=3, warnings=0, blocked=1, flared=2)
        totals = analyze.summary([first, second])
        self.assertEqual((totals["warnings"], totals["blocked"], totals["flared"]), (2, 1, 3))

    def test_one_reversal_one_zone_change(self):
        days = analyze.matched(self.rows, range(1, 2))
        self.assertEqual(days["mixed"][0]["changes"], 1)
        self.assertEqual(days["mixed"][0]["zone_changes"], 1)

    def test_safety_outranks_survival_and_attribution_cannot_break_ties(self):
        params = dict(casualties=0, survived=False, settlements=3, loss=100, correct=0)
        safe = analyze.tactical(params)
        self.assertGreater(
            safe, analyze.tactical(dict(params, casualties=1, survived=True))
        )
        self.assertEqual(safe, analyze.tactical(dict(params, correct=10)))

    def test_whole_pairs_resampled_together(self):
        # Perfect within-seed tracking gives a point interval, even though
        # casualties vary across seeds and the day scores vary independently.
        a = [game("mixed")[-1] for _ in range(10)]
        b = [game("blind")[-1] for _ in range(10)]
        for i, (x, y) in enumerate(zip(a, b)):
            x["score"].update(casualties=i % 4, loss=i)
            y["score"].update(casualties=i % 4, loss=i + 2)
        result = analyze.contrast(a, b)
        self.assertEqual(result["wtl"], [10, 0, 0])
        self.assertEqual(result["net"], [1.0, 1.0, 1.0])
        self.assertEqual(result["casualties"], [0.0, 0.0, 0.0])
        self.assertEqual(result["loss"], [-2.0, -2.0, -2.0])


if __name__ == "__main__":
    unittest.main()
