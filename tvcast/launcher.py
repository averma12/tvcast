"""Start the packaged CLI with Apple's signed Python, independently of its install environment."""
import os
import sys


def main():
    if sys.platform != "darwin":
        raise SystemExit("TV Cast requires macOS.")
    try:
        os.execv("/usr/bin/python3", ["/usr/bin/python3", "-I", os.path.realpath(__file__)] + sys.argv[1:])
    except OSError as e:
        raise SystemExit("Cannot start Apple's Python: %s. Install the Command Line Tools with"
                         " xcode-select --install." % e) from e


if __name__ == "__main__":
    # Isolated Python cannot see a pip/uv environment's site-packages, so add the package's own
    # installation directory. The code this interpreter runs uses only the standard library;
    # that directory also holds subliminal and its dependencies, built for the environment's
    # newer Python and used only by subfinder.py in a separate process. It goes after the
    # standard library, so none of them can shadow a standard module, and before Apple Python's
    # own site-packages, so an old tvcast installed there can't shadow this one.
    first_site = next((i for i, p in enumerate(sys.path) if os.path.basename(p) == "site-packages"), len(sys.path))
    sys.path.insert(first_site, os.path.dirname(os.path.dirname(os.path.realpath(__file__))))
    from tvcast.cli import main as cli_main

    cli_main()
