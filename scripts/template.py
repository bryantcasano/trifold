"""Generate the blank Sheets import template. No network or credentials."""
from pathlib import Path
import json
import openpyxl as xl
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter

root = Path(__file__).resolve().parents[1]
tabs = json.loads((root / 'docs/schema.json').read_text())
wb = xl.Workbook()
wb.remove(wb.active)
for name, fields in tabs.items():
    sh = wb.create_sheet(name)
    sh.append([s.rstrip('?') for s in fields])
    sh.freeze_panes = 'A2'
    sh.row_dimensions[1].height = 26
    sh.sheet_properties.tabColor = '008358'
    for i, field in enumerate(fields, 1):
        c = sh.cell(1, i)
        c.font = Font(b=True, color='FFFFFF')
        c.fill = PatternFill('solid', fgColor='087958' if field.endswith('?') else '073D31')
        col = sh.column_dimensions[get_column_letter(i)]
        col.width = max(20, len(field)+6)
        col.number_format = '@'
path = root / 'docs/Trifold-Schema.xlsx'
wb.save(path)
loaded = xl.load_workbook(path)
assert len(loaded.worksheets) == 17
for name, fields in tabs.items():
    assert [c.value for c in loaded[name][1]] == [s.rstrip('?') for s in fields]
    assert loaded[name].max_row == 1
print('Verified all 17 header-only tabs')
