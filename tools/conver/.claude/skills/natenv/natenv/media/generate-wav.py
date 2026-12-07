#!/usr/bin/env python3
# Generate deterministic PCM16 mono WAV stimulus via the existing media oracle.
import os
import runpy
import sys
here = os.path.dirname(os.path.abspath(__file__))
script = os.path.normpath(os.path.join(here, '..', 'scripts', 'media.py'))
sys.argv = [script, 'generate'] + sys.argv[1:]
runpy.run_path(script, run_name='__main__')
