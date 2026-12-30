"""What is written for the graphics chip: a remark at the end of a line must not swallow the code behind it."""
import re
from pathlib import Path

SRC = Path(__file__).resolve().parents[2] / "web" / "src"


def swallowed(text):
    """Remarks inside the back-quoted parts of a file that hold a statement."""
    out, inside = [], False
    for n, line in enumerate(text.splitlines(), 1):
        for m in re.finditer(r"(?<!:)//(?!/)", line):
            if (line[:m.start()].count("`") % 2 == 1) != inside and re.search(r"[\w)\]] ?[-+*/]?= ?[^=;]+;|\bif \(.*;|\);", line[m.start():]):
                out.append(n)
        if line.count("`") % 2:
            inside = not inside
    return out


def test_no_remark_hides_code_from_the_chip():
    assert swallowed("a = `x = 1.; // half of it if (y > 1.) x = 2.;`") == [1] and not swallowed("a = `x = 1.; // half of it; and no more`\nb(1) // c = 2;")
    bad = {str(p.relative_to(SRC)): lines for p in SRC.rglob("*.ts*") if (lines := swallowed(p.read_text(encoding="utf-8")))}
    assert not bad, bad
