# NexaStore

متجر إلكتروني كامل: واجهة React، وAPI بـNode/Express، وقاعدة PostgreSQL.

**الحالة الحالية: المرحلة ٢ — أساس الباك إند.** الـAPI شغال: تسجيل ودخول وجلسات
بـJWT مع تدوير الـrefresh token، وقاعدة البيانات كاملة (٢٨ جدول) بأسعار ومخزون
لكل لون/مقاس على حدة. الكتالوج والسلة والطلب والدفع والواجهة لسه في المراحل الجاية.

---

## البدء السريع (على اللابتوب)

محتاج **Node.js 20.11+** و**Docker** (أو PostgreSQL 15+ مثبت عندك).

```bash
# ١. قاعدة البيانات
docker compose up -d

# ٢. إعداد الـAPI
cd apps/api
cp .env.example .env
# افتح .env وحدّث JWT_ACCESS_SECRET بقيمة عشوائية ٤٨ بايت:
#   node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
npm install

# ٣. الجداول والبيانات التجريبية
npx prisma migrate deploy
npm run db:seed        # يطبع كلمة سر حساب الأدمن مرة واحدة

# ٤. التشغيل
npm run dev            # http://localhost:4000/health/ready
```

## الاختبارات

الاختبارات بتشتغل على قاعدة بيانات حقيقية منفصلة، وبتتفضى بين كل اختبار والتاني:

```bash
docker compose exec postgres createdb -U nexastore nexastore_test
cd apps/api
npm test
```

## شكل المشروع

```
nexastore/
├─ apps/api/            # الـAPI (المرحلة الحالية)
│  ├─ prisma/           # schema + migrations + seed
│  ├─ src/
│  │  ├─ app.ts         # يبني التطبيق وكل اعتمادياته
│  │  ├─ server.ts      # التشغيل والإغلاق الآمن
│  │  ├─ config/        # قراءة والتحقق من متغيرات البيئة
│  │  ├─ db/            # عميل Prisma
│  │  ├─ middleware/    # أخطاء، تحقق، مصادقة، صلاحيات، حدود معدل
│  │  ├─ modules/       # auth · users · health
│  │  └─ shared/        # أخطاء موحّدة + logger
│  └─ test/             # اختبارات تكامل + اختبارات وحدة
├─ compose.yaml         # PostgreSQL للتطوير
└─ .env.example
```

`apps/web` و`packages/contracts` بييجوا في مراحلهم (٦ و٣).

## القرارات المهمة

| القرار | السبب |
|---|---|
| السعر والمخزون على `ProductVariant` مش على `Product` | الأحمر مقاس M هو اللي بيتحاسب ويتعدّ، مش المنتج عمومًا |
| المال `Decimal(12,2)` | `Float` بيضيّع قروش في الجمع |
| access token ١٥ دقيقة + refresh token ٣٠ يوم بيتغير كل مرة | لو الـaccess اتسرق بيموت بسرعة، والـrefresh قابل للإلغاء فورًا |
| الـrefresh token في cookie httpOnly، والباك إند بيخزن هاشه بس | جافاسكريبت الصفحة ما تقدرش تقراه، وتسريب قاعدة البيانات ما بيديش جلسة |
| إعادة استخدام refresh token قديم = إلغاء الجلسة كلها | معناها إن حد تاني معاه التوكن |
| التحقق من الدور في السيرفر (`authorize`) | إخفاء زرار في الواجهة مش حماية |
| قيود البيانات في قاعدة البيانات كمان (CHECK وpartial unique) | endpoint فيه باج ما يقدرش يخرّب البيانات |

التفاصيل الكاملة لعقود الـAPI في `apps/api/README.md`.
