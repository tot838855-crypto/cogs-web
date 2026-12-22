# วิเคราะห์ COGS

เว็บวิเคราะห์ต้นทุนอาหารจากรายงาน **All Items Status by Cost Center** ของ myInventory
อัปโหลดไฟล์ (.xlsx, .xls, .csv) ใส่ยอดขาย แล้วดู Food, Paper, COG รวม, Waste และ Variance เทียบเป้าได้ทันที

ไฟล์ที่อัปโหลดและยอดขายอยู่ในเบราว์เซอร์ของผู้ใช้เท่านั้น เว็บนี้ไม่ส่งข้อมูลออกไปที่ใด

## วิธีคำนวณ

| ยอด | สูตร |
|---|---|
| Var. (บาท) | ราคา × Variance Quantity |
| Theo. (บาท) | ราคา × Theoretical Quantity |
| Use (บาท) | Var. + Theo. |
| Paper | ผลรวม Use ของกลุ่มบรรจุภัณฑ์ |
| Food | ผลรวม Use ของกลุ่มที่เหลือ |
| Variance | ผลรวม Var. ทุกกลุ่ม ยกเว้น Cleaning Supplies และ Supplies Used |
| Waste | ยอดที่กรอก หรือ Usage Quantity × ราคา ถ้าไม่ได้กรอก |
| เฉลี่ยใช้/วัน | Actual Quantity ÷ จำนวนวันในรายงาน |
| พอใช้อีก (วัน) | Closing Quantity ÷ เฉลี่ยใช้/วัน |

ทุกยอดรวมตามชื่อกลุ่ม ไม่ใช่เลขแถว จำนวน Item จึงเพิ่มหรือลดได้

## แท็บ COG ล่วงหน้า

ใช้ดู COG ก่อนที่ Theoretical ในระบบจะออก วางรายงานรอบล่าสุดเป็นฐาน แล้ววางไฟล์นับสต็อก **InventoryDetails** ของวันถัดมา ใส่ยอดขายและ Receive

| ยอด | สูตร |
|---|---|
| ใช้จริง | Closing ของรายงาน + Receive − Closing ที่นับ |
| Theoretical (ประเมิน) | Theoretical ของรอบฐาน ÷ ยอดขายรอบฐาน × ยอดขายใหม่ ถ้าไม่มียอดขายใช้จำนวนวันแทน |
| Waste (ประเมิน) | สัดส่วนเดียวกับรอบฐาน หรือยอดที่กรอก |

Food, Paper และ COG มาจากยอดใช้จริง จึงไม่ขึ้นกับ Theoretical ที่ประเมิน ส่วน Variance ขึ้นกับค่านี้

## ไฟล์

- `index.html`, `style.css`, `app.js` หน้าเว็บ
- `engine.js` อ่านไฟล์และคำนวณ
- `export.js` สร้างไฟล์ Excel
- `vendor/` ไลบรารี SheetJS และ ExcelJS
- `tests/` ชุดทดสอบ ใช้ข้อมูลสมมติ รันด้วย `node --test tests/*.test.js`

อย่าใส่ไฟล์สต็อกหรือยอดขายจริงใน repo นี้ เพราะเปิดเป็นสาธารณะ
