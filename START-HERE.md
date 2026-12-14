# تشغيل المشروع على VS Code

## المطلوب مرة واحدة
1. **Node.js 22** أو أحدث: https://nodejs.org
2. **MongoDB** شغالة على الجهاز (MongoDB Community Server) على `mongodb://127.0.0.1:27017`
   أو حط رابط MongoDB Atlas في `backend/.env` في سطر `MONGO_URI`.

## أول تشغيل
1. افتح فولدر `tailor-and-co` في VS Code (File → Open Folder).
2. `Ctrl+Shift+P` → **Tasks: Run Task** → **▶ First run: setup + database + start**
   - بيعمل `.env` وبيسطّب المكتبات (أول مرة بتاخد كام دقيقة)
   - بيشغّل الـ migrations والـ seed
   - بيشغّل الـ API على http://localhost:5000 والموقع على http://localhost:4200
3. افتح http://localhost:4200

## المرات الجاية
`Ctrl+Shift+P` → **Tasks: Run Task** → **Start All**

## حسابات التجربة
بتتعمل لوحدها أول ما الـ API يشتغل (لو مش موجودة)، ومعاها الـ categories الأساسية (Men / Women / Kids).

| الدور | الإيميل | الباسورد |
|---|---|---|
| Admin | admin@tailorandco.example | Admin@123 |
| Staff | staff@tailorandco.example | Staff@123 |
| Customer | customer@tailorandco.example | Customer@123 |

## التستات
Task: **Run all tests** (تستات الـ backend محتاجة MongoDB شغالة).

## رفع الصور (اختياري)
اعمل حساب مجاني على Cloudinary وحط `CLOUDINARY_URL` في `backend/.env`.
