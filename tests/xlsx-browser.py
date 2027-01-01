"""Browser round-trip regression; install playwright + openpyxl, build and serve dist.
Usage: python tests/xlsx-browser.py http://127.0.0.1:8765/ /path/to/chromium
Uses disposable browser contexts and synthetic workbooks only.
"""
import io
import sys
import tempfile
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

from openpyxl import Workbook, load_workbook
from playwright.sync_api import sync_playwright, expect

URL, CHROMIUM = sys.argv[1:3]
NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
Q = lambda tag: f'{{{NS}}}{tag}'
CRLF = '첫 줄, "검토"\r\n다음 줄'
LONG = '1234567890123456789'
VALUES = {'A1':'000123','B1':'=A1+1','C1':10,'D1':'=B1+C1','E1':'=C1*2','F1':'=D1+E1',
          'G1':LONG,'H1':CRLF,'I1':'  공백  ','J1':'=C1+3','K1':'','L1':'=SUM(A1:C1)',
          'M1':'=AVERAGE(A1:C1)','N1':'=COUNT(A1:C1)','O1':'=SUM(A1:Z999999999)'}
TEXT = {'A1','B1','G1','H1','I1','K1','O1'}

def fixture(path, malformed=None):
    w = Workbook()
    for ref, value in VALUES.items():
        c = w.active[ref]
        c.value = value
        if ref in TEXT:
            c.data_type = 's'
    raw = io.BytesIO()
    w.save(raw)
    with zipfile.ZipFile(raw) as orig, zipfile.ZipFile(path,'w',zipfile.ZIP_DEFLATED) as out:
        for name in orig.namelist():
            data = orig.read(name)
            if name == 'xl/worksheets/sheet1.xml':
                root = ET.fromstring(data)
                cells = {c.get('r'):c for c in root.iter(Q('c'))}
                for ref, typ, val in [('B1','s','0'),('I1','str',VALUES['I1']),('J1','str','13'),('K1','s','1')]:
                    c = cells[ref]
                    c.set('t',typ)
                    if ref!='J1':
                        for child in list(c):
                            c.remove(child)
                    v = c.find(Q('v'))
                    if v is None:
                        v = ET.SubElement(c,Q('v'))
                    v.text = '99' if malformed=='index' and ref=='B1' else val
                if malformed=='formula':
                    cells['D1'].find(Q('f')).text=None
                data = ET.tostring(root,encoding='utf-8').replace(b'\r',b'&#13;')
            elif name == '[Content_Types].xml':
                root = ET.fromstring(data)
                ns=root.tag.split('}')[0]+'}'
                ET.SubElement(root,ns+'Override',PartName='/xl/sharedStrings.xml',
                              ContentType='application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml')
                data=ET.tostring(root,encoding='utf-8')
            elif name == 'xl/_rels/workbook.xml.rels':
                root = ET.fromstring(data)
                ns=root.tag.split('}')[0]+'}'
                ET.SubElement(root,ns+'Relationship',Id='rIdSharedStrings',
                              Type='http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings',
                              Target='sharedStrings.xml')
                data=ET.tostring(root,encoding='utf-8')
            out.writestr(name,data)
        out.writestr('xl/sharedStrings.xml',f'<sst xmlns="{NS}" count="2" uniqueCount="2"><si><r><t>=A1</t></r><r><t>+1</t></r></si><si><t></t></si></sst>')

def xmlcells(path):
    with zipfile.ZipFile(path) as z:
        root=ET.fromstring(z.read('xl/worksheets/sheet1.xml'))
    return {c.get('r'):c for c in root.iter(Q('c'))}

def check_download(path, expected, texts):
    cells=xmlcells(path)
    for ref,val in expected.items():
        c=cells[ref]
        if ref in texts:
            assert c.get('t')=='inlineStr' and c.find(Q('f')) is None,(ref,ET.tostring(c))
            assert ''.join(t.text or '' for t in c.iter(Q('t')))==val,(ref,ET.tostring(c),val)
        elif isinstance(val,int):
            assert c.get('t') in (None,'n') and c.findtext(Q('v'))==str(val)
        else:
            assert c.findtext(Q('f'))==val[1:] and c.get('t') is None,(ref,ET.tostring(c))
    # Independent workbook reader: formula text vs string and numeric types.
    ws=load_workbook(path,data_only=False).active
    for ref,val in expected.items():
        if ref in texts:
            assert ws[ref].data_type=='s' and (ws[ref].value or '')==val,(ref,ws[ref].value,ws[ref].data_type)
        elif isinstance(val,int):
            assert ws[ref].data_type=='n' and ws[ref].value==val
        else:
            assert ws[ref].data_type=='f' and ws[ref].value==val

def workspace(page):
    return page.evaluate("JSON.parse(localStorage.getItem('maruwrite_docs_v1'))")
def upload(page,path):
    page.locator('input[type=file][accept*=xlsx]').set_input_files(str(path))
def cell(page,ref):
    return page.get_by_role('textbox',name=ref,exact=True)
def val(page,ref,value):
    expect(cell(page,ref)).to_have_value(value)
def select(page,ref):
    cell(page,ref).focus()
def export(page,path):
    with page.expect_download() as d:
        page.get_by_role('button',name='.xlsx',exact=True).click()
    d.value.save_as(path)
def check_grid(page,b='=A1+1',c='10'):
    # Keep a text cell selected, so real formulas show calculated results.
    select(page,'A1')
    for ref,value in {'A1':'000123','B1':b,'C1':c,'D1':c,'E1':str(int(c)*2),'F1':str(int(c)*3),
                      'G1':LONG,'H1':CRLF.replace('\r\n','\n'),'I1':'  공백  ','J1':str(int(c)+3),
                      'K1':'','L1':c,'M1':f'{int(c):.2f}','N1':'1','O1':'=SUM(A1:Z999999999)'}.items():
        val(page,ref,value)

def run(browser, root, width):
    context=browser.new_context(viewport={'width':width,'height':900},accept_downloads=True)
    page=context.new_page()
    errors=[]; external=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('request',lambda req: external.append(req.url) if not req.url.startswith(URL) and not req.url.startswith('blob:') else None)
    page.goto(URL)
    upload(page,root/'mixed.xlsx')
    expect(cell(page,'A1')).to_be_visible()
    check_grid(page)
    first=workspace(page)[0]['sheets'][0]
    assert first['cells'][0][7]==CRLF
    assert set(first['literalCells'])=={f'0:{i}' for i in (0,1,6,7,8,10,14)}
    select(page,'B1')
    toggle=page.get_by_role('button',name='선택한 셀 텍스트 모드')
    expect(toggle).to_have_attribute('aria-pressed','true')
    select(page,'O1')
    toggle.click()
    select(page,'A1')
    val(page,'O1','#REF!')
    select(page,'O1')
    toggle.click()
    select(page,'A1')
    val(page,'O1',VALUES['O1'])
    first_path=root/f'first-{width}.xlsx'
    export(page,first_path)
    check_download(first_path,VALUES,TEXT)
    upload(page,first_path)
    expect(page.get_by_text(f'로컬에서 불러옴: first-{width}.xlsx',exact=True)).to_be_visible()
    check_grid(page)
    # Edit while preserving imported text type, then numeric cell/row/col, toggle explicitly and back.
    select(page,'B1')
    cell(page,'B1').fill('=C1*100')
    select(page,'C1')
    expect(toggle).to_have_attribute('aria-pressed','false')
    cell(page,'C1').fill('12')
    select(page,'B1')
    expect(toggle).to_have_attribute('aria-pressed','true')
    toggle.click()
    select(page,'A1')
    val(page,'B1','1,200')
    val(page,'D1','1,212')
    select(page,'B1')
    toggle.click()
    check_grid(page,'=C1*100','12')
    page.get_by_role('button',name='행 추가',exact=True).click()
    page.get_by_role('button',name='열 추가',exact=True).click()
    page.reload()
    expect(cell(page,'A1')).to_be_visible()
    check_grid(page,'=C1*100','12')
    assert len(workspace(page)[0]['sheets'][0]['cells'])==13
    assert len(workspace(page)[0]['sheets'][0]['cells'][0])==16
    second_path=root/f'second-{width}.xlsx'
    export(page,second_path)
    expected=dict(VALUES,B1='=C1*100',C1=12)
    check_download(second_path,expected,TEXT)
    upload(page,second_path)
    expect(page.get_by_text(f'로컬에서 불러옴: second-{width}.xlsx',exact=True)).to_be_visible()
    check_grid(page,'=C1*100','12')
    before=workspace(page)
    for bad in ('index','formula'):
        upload(page,root/f'{bad}.xlsx')
        expect(page.get_by_text(f'파일 열기 오류 ({bad}.xlsx):',exact=False)).to_be_visible()
        assert workspace(page)==before
    # Actual CSV -> XLSX -> import -> second XLSX preserves literal types.
    upload(page,root/'csv.csv')
    expect(page.get_by_text('로컬에서 불러옴: csv.csv',exact=True)).to_be_visible()
    val(page,'A1','000123');val(page,'B1','=A1+1');val(page,'C1',LONG)
    expect(toggle).to_be_disabled()
    csvpath=root/f'csv-first-{width}.xlsx'
    export(page,csvpath)
    cv={'A1':'000123','B1':'=A1+1','C1':LONG}
    check_download(csvpath,cv,set(cv))
    upload(page,csvpath)
    expect(page.get_by_text(f'로컬에서 불러옴: csv-first-{width}.xlsx',exact=True)).to_be_visible()
    val(page,'A1','000123');val(page,'B1','=A1+1');val(page,'C1',LONG)
    expect(toggle).to_have_attribute('aria-pressed','true')
    csvpath2=root/f'csv-second-{width}.xlsx'
    export(page,csvpath2)
    check_download(csvpath2,cv,set(cv))
    dims=page.evaluate('({w:innerWidth, doc:document.documentElement.scrollWidth})')
    assert dims['w']==dims['doc'],dims
    assert not errors,errors
    assert not external,external
    print(f'{width}: mixed types, 2 XLSX round trips, editing/reload, invalid inputs, CSV round trip; width={dims}, errors={len(errors)}, external={len(external)}')
    context.close()

with tempfile.TemporaryDirectory() as d, sync_playwright() as p:
    root=Path(d)
    fixture(root/'mixed.xlsx')
    fixture(root/'index.xlsx','index')
    fixture(root/'formula.xlsx','formula')
    (root/'csv.csv').write_bytes(('\ufeff000123,=A1+1,'+LONG+'\r\n').encode('utf-8'))
    browser=p.chromium.launch(executable_path=CHROMIUM,args=['--no-sandbox','--disable-gpu','--no-zygote'])
    for width in (1440,390,320):
        run(browser,root,width)
    browser.close()
