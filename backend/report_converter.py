"""
Converts the generated markdown cleaning report into other formats:
- txt  : strips markdown syntax, plain text
- pdf  : rendered with reportlab
- docx : rendered with python-docx
- md   : returned as-is
"""

import re
from io import BytesIO


def markdown_to_text(md_content: str) -> str:
    """Strip markdown syntax for a plain text version."""
    text = md_content

    # Headers: "# Title" -> "Title"
    text = re.sub(r"^#{1,6}\s*(.+)$", r"\1", text, flags=re.MULTILINE)
    # Bold/italic markers
    text = re.sub(r"\*\*(.+?)\*\*", r"\1", text)
    text = re.sub(r"\*(.+?)\*", r"\1", text)
    # Inline code
    text = re.sub(r"`(.+?)`", r"\1", text)
    # Blockquote markers
    text = re.sub(r"^>\s*", "", text, flags=re.MULTILINE)
    # Horizontal rules
    text = re.sub(r"^---+$", "-" * 40, text, flags=re.MULTILINE)
    # Table separator rows e.g. |---|---|
    text = re.sub(r"^\|[\s\-:|]+\|$", "", text, flags=re.MULTILINE)
    # Table rows: "| a | b |" -> "a | b"
    text = re.sub(r"^\|(.+)\|$", lambda m: m.group(1).strip(" |").replace("|", " | "), text, flags=re.MULTILINE)

    # Collapse excess blank lines
    text = re.sub(r"\n{3,}", "\n\n", text)

    return text.strip() + "\n"


def _parse_markdown_blocks(md_content: str):
    """
    Very lightweight markdown parser that yields a list of block dicts:
    {"type": "h1"|"h2"|"h3"|"p"|"li"|"table"|"hr", "text"/"rows": ...}
    Enough for our generated report structure.
    """
    blocks = []
    lines = md_content.split("\n")
    i = 0
    while i < len(lines):
        line = lines[i].rstrip()

        if not line.strip():
            i += 1
            continue

        if line.startswith("### "):
            blocks.append({"type": "h3", "text": line[4:].strip()})
        elif line.startswith("## "):
            blocks.append({"type": "h2", "text": line[3:].strip()})
        elif line.startswith("# "):
            blocks.append({"type": "h1", "text": line[2:].strip()})
        elif line.startswith("---"):
            blocks.append({"type": "hr"})
        elif line.startswith("|"):
            # Table block - collect contiguous table rows
            table_rows = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                row_line = lines[i].strip()
                if not re.match(r"^\|[\s\-:|]+\|$", row_line):
                    cells = [c.strip() for c in row_line.strip("|").split("|")]
                    table_rows.append(cells)
                i += 1
            blocks.append({"type": "table", "rows": table_rows})
            continue
        elif line.startswith("- ") or line.startswith("* "):
            blocks.append({"type": "li", "text": line[2:].strip()})
        elif line.startswith(">"):
            blocks.append({"type": "quote", "text": line.lstrip(">").strip()})
        else:
            blocks.append({"type": "p", "text": line.strip()})

        i += 1

    return blocks


def _clean_inline(text: str) -> str:
    """Remove markdown bold/code markers for rendering in PDF/DOCX."""
    text = re.sub(r"\*\*(.+?)\*\*", r"\1", text)
    text = re.sub(r"`(.+?)`", r"\1", text)
    text = re.sub(r"\*(.+?)\*", r"\1", text)
    return text


def markdown_to_pdf(md_content: str) -> bytes:
    """Render markdown report as a PDF using reportlab."""
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib.units import inch
    from reportlab.lib import colors
    from reportlab.platypus import (
        SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, HRFlowable
    )

    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer, pagesize=A4,
        topMargin=0.8 * inch, bottomMargin=0.8 * inch,
        leftMargin=0.8 * inch, rightMargin=0.8 * inch
    )

    styles = getSampleStyleSheet()
    h1 = ParagraphStyle("H1", parent=styles["Heading1"], fontSize=20, spaceAfter=12, textColor=colors.HexColor("#1a1a2e"))
    h2 = ParagraphStyle("H2", parent=styles["Heading2"], fontSize=15, spaceAfter=8, spaceBefore=14, textColor=colors.HexColor("#4338ca"))
    h3 = ParagraphStyle("H3", parent=styles["Heading3"], fontSize=12, spaceAfter=6, spaceBefore=10, textColor=colors.HexColor("#333333"))
    body = ParagraphStyle("Body", parent=styles["BodyText"], fontSize=10, leading=15, spaceAfter=6)
    quote = ParagraphStyle("Quote", parent=body, leftIndent=14, textColor=colors.HexColor("#555555"), borderColor=colors.HexColor("#cccccc"))
    li = ParagraphStyle("Li", parent=body, leftIndent=18, bulletIndent=6)

    blocks = _parse_markdown_blocks(md_content)
    story = []

    for b in blocks:
        t = b["type"]
        if t == "h1":
            story.append(Paragraph(_clean_inline(b["text"]), h1))
        elif t == "h2":
            story.append(Paragraph(_clean_inline(b["text"]), h2))
        elif t == "h3":
            story.append(Paragraph(_clean_inline(b["text"]), h3))
        elif t == "hr":
            story.append(Spacer(1, 4))
            story.append(HRFlowable(width="100%", color=colors.HexColor("#dddddd")))
            story.append(Spacer(1, 4))
        elif t == "quote":
            story.append(Paragraph(_clean_inline(b["text"]), quote))
        elif t == "li":
            story.append(Paragraph("• " + _clean_inline(b["text"]), li))
        elif t == "table":
            rows = b["rows"]
            if not rows:
                continue
            data = [[Paragraph(_clean_inline(c), body) for c in row] for row in rows]
            table = Table(data, repeatRows=1)
            table.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#6366f1")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#dddddd")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f5f5f9")]),
            ]))
            story.append(table)
            story.append(Spacer(1, 8))
        else:  # paragraph
            if b["text"]:
                story.append(Paragraph(_clean_inline(b["text"]), body))

    doc.build(story)
    return buffer.getvalue()


def markdown_to_docx(md_content: str) -> bytes:
    """Render markdown report as a DOCX using python-docx."""
    from docx import Document
    from docx.shared import Pt, RGBColor
    from docx.enum.table import WD_TABLE_ALIGNMENT

    document = Document()

    blocks = _parse_markdown_blocks(md_content)

    for b in blocks:
        t = b["type"]
        if t == "h1":
            document.add_heading(_clean_inline(b["text"]), level=0)
        elif t == "h2":
            document.add_heading(_clean_inline(b["text"]), level=1)
        elif t == "h3":
            document.add_heading(_clean_inline(b["text"]), level=2)
        elif t == "hr":
            document.add_paragraph("─" * 50)
        elif t == "quote":
            p = document.add_paragraph(_clean_inline(b["text"]))
            p.style = document.styles["Intense Quote"] if "Intense Quote" in [s.name for s in document.styles] else p.style
        elif t == "li":
            document.add_paragraph(_clean_inline(b["text"]), style="List Bullet")
        elif t == "table":
            rows = b["rows"]
            if not rows:
                continue
            n_cols = max(len(r) for r in rows)
            table = document.add_table(rows=0, cols=n_cols)
            table.alignment = WD_TABLE_ALIGNMENT.LEFT
            table.style = "Light Grid Accent 1"
            for r_idx, row in enumerate(rows):
                cells = table.add_row().cells
                for c_idx in range(n_cols):
                    text = row[c_idx] if c_idx < len(row) else ""
                    cells[c_idx].text = _clean_inline(text)
                    if r_idx == 0:
                        for p in cells[c_idx].paragraphs:
                            for run in p.runs:
                                run.bold = True
        else:
            if b["text"]:
                document.add_paragraph(_clean_inline(b["text"]))

    buffer = BytesIO()
    document.save(buffer)
    return buffer.getvalue()


def convert_report(md_content: str, target_format: str) -> bytes:
    """
    Converts markdown report content to the target format.
    Returns bytes ready to be sent as a file.
    """
    target_format = target_format.lower()

    if target_format == "md":
        return md_content.encode("utf-8")
    elif target_format == "txt":
        return markdown_to_text(md_content).encode("utf-8")
    elif target_format == "pdf":
        return markdown_to_pdf(md_content)
    elif target_format == "docx":
        return markdown_to_docx(md_content)
    else:
        raise ValueError(f"Unsupported format: {target_format}")
