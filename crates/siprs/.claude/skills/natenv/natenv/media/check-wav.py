#!/usr/bin/env python3
# Compare reference and received WAV files via the existing media oracle.
import os
import runpy
import sys
here = os.path.dirname(os.path.abspath(__file__))
script = os.path.normpath(os.path.join(here, '..', 'scripts', 'media.py'))
sys.argv = [script, 'check'] + sys.argv[1:]
runpy.run_path(script, run_name='__main__')
