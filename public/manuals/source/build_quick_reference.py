from pathlib import Path
import argparse,html
from reportlab.pdfgen import canvas
from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.graphics.shapes import Drawing
from reportlab.graphics import renderPDF
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph
from reportlab.lib.styles import ParagraphStyle
from pypdf import PdfReader

ROOT=Path(__file__).resolve().parent.parent
parser=argparse.ArgumentParser()
parser.add_argument('--output',type=Path,default=ROOT/'output/pdf/yongjie-quote-quick-reference-2026-12-14-v3.pdf')
out=parser.parse_args().output;out.parent.mkdir(parents=True,exist_ok=True)
pdfmetrics.registerFont(TTFont('QuickCJK','C:/Windows/Fonts/msjh.ttc',subfontIndex=0))
pdfmetrics.registerFont(TTFont('QuickBold','C:/Windows/Fonts/msjhbd.ttc',subfontIndex=0))
W,H=A4;L=34;CW=W-2*L
NAVY=colors.HexColor('#132B4A');BLUE=colors.HexColor('#1745A6');LINE=colors.HexColor('#B4C5DC')
c=canvas.Canvas(str(out),pagesize=A4,pageCompression=1)
c.setTitle('永捷報價快速操作表 - 登入、員工權限、保存與輸出')
c.setAuthor('永捷系統科技');c.setSubject('A4一頁式；檢測、維修、租賃共用')
body=ParagraphStyle('body',fontName='QuickCJK',fontSize=13,leading=18,textColor=NAVY,wordWrap='CJK')
small=ParagraphStyle('small',fontName='QuickCJK',fontSize=11.5,leading=15.5,textColor=NAVY,wordWrap='CJK')
def text(t,x,y,width,style=body):
 p=Paragraph(html.escape(t,quote=False),style);_,height=p.wrap(width,H)
 p.drawOn(c,x,y-height);return y-height
def heading(n,title,top):
 c.setFillColor(BLUE);c.roundRect(L,top-27,38,27,6,fill=1,stroke=0)
 c.setFillColor(colors.white);c.setFont('QuickBold',15);c.drawCentredString(L+19,top-20,n)
 c.setFillColor(NAVY);c.setFont('QuickBold',17);c.drawString(L+50,top-21,title)
 return top-32
def bullet(n,t,y):
 c.setFillColor(BLUE);c.setFont('QuickBold',12.5);c.drawString(L+7,y-15,n)
 return text(t,L+31,y,CW-38)-3
def divider(y):
 c.setStrokeColor(LINE);c.line(L,y,L+CW,y);return y-10

c.setFillColor(NAVY);c.setFont('QuickBold',27);c.drawString(L,H-42,'報價快速操作表')
c.setFont('QuickCJK',13);c.drawString(L,H-65,'檢測・維修・租賃共用  |  先登入，再保存與交付')
y=heading('01','登入與員工權限',H-80)
y=bullet('1','先按「團隊紀錄」，輸入本人公司信箱及目前密碼。三套同帳號，各自登入。',y)
y=bullet('2','檢測／維修按「登入團隊」；租賃按「登入租賃團隊」。',y)
y=bullet('3','24小時／專用電腦30天／共用電腦僅本次；共用電腦離開要登出。',y)
roles=[
 '助理／已開通工程師：可估價、預覽、保存、查看及載入同團隊案件、複製及列印；不需主管核准。',
 '主管專屬：員工新增／停用／權限、維修公司價目、公告管理、主管私有成本及後台管理紀錄。'
]
role_paragraphs=[];role_height=18
for line in roles:
 p=Paragraph(html.escape(line,quote=False),small);_,height=p.wrap(CW-24,H)
 role_paragraphs.append((p,height));role_height+=height+5
c.setFillColor(colors.HexColor('#EEF4FC'));c.setStrokeColor(LINE)
c.roundRect(L,y-role_height,CW,role_height,7,fill=1,stroke=1)
yy=y-9
for p,height in role_paragraphs:p.drawOn(c,L+12,yy-height);yy-=height+5
y-=role_height+12
y=heading('02','保存、複製與列印',y)
y=bullet('1','核對「客戶報價預覽」，按「保存到團隊」，確認保存成功。',y)
y=bullet('2','按「複製客戶報價」；未保存或有漏填，中央會出現確認視窗。',y)
y=bullet('3','選「保存到團隊並繼續」；先傳試算可選「只輸出目前畫面」。',y)
y=bullet('4','看到「已複製客戶報價」，貼到LINE核對後再傳給客戶。',y)
y=text('本機草稿與只輸出目前畫面不等於已保存共用；成功保存後，同事才查得到。',L+7,y,CW-14,small)-6
y=text('列印：按「列印客戶報價」，確認後列印或存PDF；下載HTML時，開檔按「列印報價」。',L+7,y,CW-14,small)-10
y=heading('03','手機無法自動複製',divider(y))
y=bullet('1','「手動複製客戶報價」→「選取全部文字」→長按選「複製」。',y)
y=bullet('2','貼到LINE核對後，再按「完成／關閉」；關閉不會替你複製。',y)
y=text('電腦選取後按Ctrl+C；Mac按Command+C。手機受限制，改用Chrome或Safari。',L+7,y,CW-14,small)-5
y=text('保存失敗先依提示重試；登入失敗先手動輸入目前密碼，仍失敗請找主管。保固／驅動查詢免登入。',L+7,y,CW-14,small)-8
assert y>220,f'Content overflow: QR section begins at {y}'
c.setStrokeColor(LINE);c.line(L,y,W-L,y)
c.setFillColor(NAVY);c.setFont('QuickBold',13);c.drawString(L,y-20,'手機掃描開啟程式（需員工登入）')
links=[
 ('檢測報價','https://yongjiesystems.github.io/testing/',['https://yongjiesystems.github.io/','testing/']),
 ('維修估價','https://yongjiesystems.github.io/Maintenance/',['https://yongjiesystems.github.io/','Maintenance/']),
 ('租賃估價','https://equipment-rental-calculator.vercel.app/',['https://equipment-rental-','calculator.vercel.app/'])
]
col=CW/3;size=76
for i,(label,url,lines) in enumerate(links):
 x=L+i*col;cx=x+col/2
 c.setFillColor(NAVY);c.setFont('QuickBold',13);c.drawCentredString(cx,y-42,label)
 qr=QrCodeWidget(url,barLevel='M',barBorder=4)
 bounds=qr.getBounds();qw=bounds[2]-bounds[0];qh=bounds[3]-bounds[1]
 d=Drawing(size,size,transform=[size/qw,0,0,size/qh,0,0]);d.add(qr)
 renderPDF.draw(d,c,cx-size/2,y-125)
 c.linkURL(url,(x+2,y-156,x+col-2,y-30),relative=0,thickness=0)
 c.setFillColor(BLUE);c.setFont('Helvetica',8.4)
 for j,line in enumerate(lines):c.drawCentredString(cx,y-138-j*11,line)
text('詳細步驟：各程式 → 操作說明／教育訓練 → 員工手冊',L,y-163,CW,small)
c.setStrokeColor(LINE);c.line(L,35,W-L,35)
c.setFillColor(NAVY);c.setFont('QuickCJK',9)
c.drawString(L,21,'永捷系統科技  |  內部操作參考，請勿當作客戶報價')
c.drawRightString(W-L,21,'2026.12.14  第3版  |  A4直式')
c.showPage();c.save()
r=PdfReader(out);assert len(r.pages)==1;page=r.pages[0];assert abs(float(page.mediabox.width)-W)<1
content=page.extract_text()
for t in ['登入租賃團隊','已開通工程師','主管專屬','30天','保存到團隊','只輸出目前畫面','選取全部文字','長按','完成／關閉','Chrome','Safari']:assert t in content,t
assert '\ufffd' not in content
assert '123456' not in content
print(f'Created one A4 page, {out.stat().st_size} bytes: {out}')
