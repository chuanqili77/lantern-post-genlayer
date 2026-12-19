import json
from pathlib import Path
import types
import unittest


class UserError(Exception):
    pass


def load(name):
    sdk = types.SimpleNamespace(
        Contract=object,
        vm=types.SimpleNamespace(UserError=UserError),
        public=types.SimpleNamespace(view=lambda f: f, write=lambda f: f),
        message=types.SimpleNamespace(sender_address="owner"),
        eq_principle=types.SimpleNamespace(strict_eq=lambda f: f()),
        nondet=types.SimpleNamespace(web=types.SimpleNamespace(get=None)),
    )
    ns = dict(gl=sdk, Address=str, TreeMap=dict, u256=int)
    text = (Path(__file__).parents[1] / ("contracts/" + name + ".py")).read_text()
    exec(compile(text.replace("from genlayer import *", ""), name, "exec"), ns)
    return ns, sdk


class Circle(unittest.TestCase):
    def setUp(self):
        ns, self.gl = load("lantern_post")
        self.app = ns["LanternPost"]()
        self.app.stories, self.app.slips = {}, {}
        self.advance = ns["advance"]
        self.post("owner", "fox", "rabbit", 0, 0)

    def post(self, author, giver, receiver, number=1, turn=1):
        self.gl.message.sender_address = author
        self.gl.nondet.exec_prompt = lambda *a, **k: dict(giver=giver, receiver=receiver)
        self.app.send(number, turn, giver + " handed the lantern to " + receiver)

    def test_closed_tour(self):
        self.post("b", "rabbit", "heron")
        self.post("c", "heron", "fox", 1, 2)
        self.assertEqual(json.loads(self.app.get(1))["status"], "SEALED")
        with self.assertRaises(UserError):
            self.post("d", "fox", "rabbit", 1, 3)

    def test_collision(self):
        before = self.app.get(1)
        for giver, receiver, reason in [("fox", "heron", "WRONG_HOLDER"),
             ("rabbit", "fox", "EARLY_RETURN"), ("rabbit", "owl", "UNCLEAR")]:
            self.post("b", giver, receiver)
            self.assertEqual(json.loads(self.app.slip(1, "b"))["outcome"], reason)
            self.assertEqual(self.app.get(1), before)

    def test_wrong_return(self):
        self.post("b", "rabbit", "heron")
        self.post("c", "heron", "rabbit", 1, 2)
        self.assertEqual(json.loads(self.app.slip(1, "c"))["outcome"], "RETURN_REQUIRED")

    def test_stale_or_repeat(self):
        with self.assertRaises(UserError):
            self.post("owner", "rabbit", "heron")
        with self.assertRaises(UserError):
            self.post("b", "rabbit", "heron", 1, 0)

    def test_all_routes(self):
        import itertools
        accepted = []
        for tour in itertools.product(["fox", "rabbit", "heron"], repeat=3):
            path = ["fox"]
            for target in tour:
                if target == path[-1] or self.advance(path, [path[-1], target]) != "DELIVERED":
                    break
                path.append(target)
            if len(path) == 4:
                accepted.append(tour)
        self.assertCountEqual(accepted, [("rabbit","heron","fox"),("heron","rabbit","fox")])

    def test_no_consensus(self):
        before = self.app.get(1)
        def fail(f):
            raise RuntimeError("No agreement")
        self.gl.eq_principle.strict_eq = fail
        with self.assertRaises(RuntimeError):
            self.post("b", "rabbit", "heron")
        self.assertEqual(self.app.get(1), before)
