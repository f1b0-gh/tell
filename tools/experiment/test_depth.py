"""Whole-day pairing and presence calibration controls."""
import unittest

import depth
import opening


class DepthTest(unittest.TestCase):
    def setUp(self):
        self.rows = [
            dict(seed=2, scenario="Trail", pack="valley", digest="b" if p == "fixed" else "a",
                 version=4, replayed=True, policy=p, first="close", risk=5, intensity=1,
                 present=False, active=False, commands=12, estimate=1000, before=6000)
            for p in depth.ARMS
        ]

    def test_only_fixed_can_change_digest(self):
        self.assertEqual(len(depth.pair(self.rows, range(2, 3))["fixed"]), 1)
        for key, value in [("risk", 65), ("present", True), ("digest", "b"),
                           ("version", 3), ("replayed", False), ("seed", 7)]:
            with self.assertRaises(ValueError):
                depth.pair([dict(self.rows[0], **{key: value})] + self.rows[1:], range(2, 3))
        with self.assertRaises(ValueError):
            depth.pair(self.rows[:-1], range(2, 3))
        with self.assertRaises(ValueError):
            depth.pair(self.rows + self.rows[:1], range(2, 3))

    def test_calibration_keeps_silent_opponents_and_false_alarms_separate(self):
        absent = self.rows[0]
        silent = dict(absent, present=True, estimate=2000, before=7000)
        active = dict(silent, active=True, estimate=9000)
        report = depth.calibration([absent, silent, active], "estimate")
        self.assertEqual(report["absent"], [0, 1])
        self.assertEqual(report["silent"], [0, 1])
        self.assertEqual(report["active"], [1, 1])
        self.assertEqual(report["brier"], 0.44)
        self.assertEqual(depth.brier_interval([absent] * 4), [-0.7, -0.7, -0.7])

    def test_response_pairs_preserve_intensity_and_control_direction(self):
        score = dict(casualties=0, survived=True, settlements=0, loss=5)
        safe = dict(score=score, commands=9)
        hurt = dict(score=dict(score, casualties=1), commands=7)
        low = dict(self.rows[0], close=safe, ranged=hurt, mixed="close")
        high = dict(low, seed=3, intensity=2, close=hurt, ranged=safe, mixed="ranged")
        result = opening.report([high, low], range(2, 4))["by_intensity"]
        self.assertEqual(result[1]["close_vs_ranged"]["wtl"], [1, 0, 0])
        self.assertEqual(result[2]["close_vs_ranged"]["wtl"], [0, 0, 1])
        for rows in ([low], [low, low], [low, dict(high, digest="b")],
                     [low, dict(high, replayed=False)]):
            with self.assertRaises(ValueError):
                opening.report(rows, range(2, 4))


if __name__ == "__main__":
    unittest.main()
