from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.pdfencrypt import StandardEncryption
from reportlab.lib.colors import HexColor
import pypdfium2 as pdf
from pathlib import Path
OUT=Path(__file__).resolve().parent.parent/'tests'/'fixtures'  # test fixtures only; the app ships no sample files
for locked in (False,True):
 name=str(OUT/('protected.pdf' if locked else 'market.pdf'))
 c=Canvas(name,pagesize=(595,842),encrypt=StandardEncryption('market123',strength=128) if locked else None)
 c.setFillColor(HexColor('#103d35'));c.rect(0,719,595,123,fill=1,stroke=0)
 c.setFillColorRGB(1,1,1);c.setFont('Helvetica-Bold',22);c.drawString(44,786,'Market stall   /   Account activity')
 c.setFont('Helvetica',12);c.drawString(44,756,'SYNTHETIC STATEMENT     |     JAN - MAR 2026     |     THB')
 c.setFillColor(HexColor('#163d35'));c.setFont('Helvetica-Bold',11)
 for x,s in [(45,'Date'),(190,'Description'),(476,'Amount')]:c.drawString(x,691,s)
 c.setFont('Helvetica',11)
 for m in range(1,4):
  for i,(desc,n) in enumerate([('QR SALE',15400+m*600),('SELF TRANSFER',5000),('SUPPLIER STOCK',-9200),('QR MARKET',13200-m*300),('STALL RENT',-2800),('QR REFUND',-450),('HOUSEHOLD',-4700),('LOAN PAYMENT',-1300)]):
   y=665-((m-1)*8+i)*24
   c.drawString(45,y,f'2026-{m:02}-{2+i*3:02}');c.drawString(190,y,desc);c.drawRightString(530,y,f'{n:+,.2f}')
 c.drawString(45,49,'Fictional classroom example. No bank or customer records.')
 c.save()
 doc=pdf.PdfDocument(name,password='market123' if locked else None)
 doc[0].render(scale=.56).to_pil().save('/tmp/'+name+'.png')
