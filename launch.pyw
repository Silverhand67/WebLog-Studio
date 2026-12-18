"""Double-click launcher using the project's environment when available."""
import os
from pathlib import Path
import sys

if __name__ == "__main__":
    if not getattr(sys, "frozen", False) and sys.prefix == sys.base_prefix:
        python = Path(__file__).parent / ".venv" / "Scripts" / "pythonw.exe"
        if python.is_file():
            os.execv(str(python), [str(python), __file__, *sys.argv[1:]])
    from weblog_studio.desktop import launch
    launch()
