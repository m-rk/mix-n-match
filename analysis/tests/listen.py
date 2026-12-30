"""Runs the slow part once for each made-up track and keeps the result: listen.py WEIGHTS OUT FILES..."""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import file_start
import hear

weights, out = sys.argv[1:3]
m = hear.model(weights, 1)
for f in sys.argv[3:]:
    to = os.path.join(out, os.path.basename(f)[:-4] + ".npz")
    if not os.path.exists(to):
        y, rate, _ = file_start.read(f)
        np.savez(to, **hear.hear(y, rate, m))
