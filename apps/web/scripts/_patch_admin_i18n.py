import re

path = '/downloads/nexastore/apps/web/src/lib/i18n.tsx'
text = open(path, encoding='utf-8').read()

T = {
 'admin.badge': ('لوحة التحكم', 'Admin'),
 'admin.backToStore': ('رجوع للمتجر', 'Back to the store'),
 'admin.guard.title': ('الصفحة دي للأدمن', 'This page is for admins'),
 'admin.guard.body': ('سجّل دخول بحساب أدمن عشان تدخل لوحة التحكم.', 'Sign in with an admin account to open the dashboard.'),
 'admin.nav.overview': ('نظرة عامة', 'Overview'),
 'admin.nav.orders': ('الطلبات', 'Orders'),
 'admin.nav.products': ('المنتجات', 'Products'),
 'admin.overview.title': ('نظرة عامة', 'Overview'),
 'admin.overview.body': ('أرقام المتجر من الـAPI مباشرة، مش محسوبة في المتصفح.', 'Store numbers straight from the API, not counted in the browser.'),
 'admin.overview.recent': ('آخر الطلبات', 'Recent orders'),
 'admin.overview.allOrders': ('كل الطلبات', 'All orders'),
 'admin.stats.orders': ('الطلبات', 'Orders'),
 'admin.stats.ordersHint': ('كل الطلبات المسجلة', 'All recorded orders'),
 'admin.stats.revenue': ('قيمة الطلبات', 'Order value'),
 'admin.stats.revenueHint': ('بدون الملغي والمسترد', 'Excluding cancelled and refunded'),
 'admin.stats.average': ('متوسط الطلب', 'Average order'),
 'admin.stats.averageHint': ('على الطلبات السارية', 'Across live orders'),
 'admin.stats.products': ('منتجات نشطة', 'Active products'),
 'admin.stats.productsHint': ('ظاهرة في المتجر', 'Visible in the store'),
 'admin.orders.title': ('الطلبات', 'Orders'),
 'admin.orders.body': ('تابع كل طلب وحرّك حالته من هنا.', 'Track every order and move it along from here.'),
 'admin.orders.all': ('الكل', 'All'),
 'admin.orders.search': ('رقم الطلب أو العميل', 'Order number or customer'),
 'admin.orders.number': ('رقم الطلب', 'Order'),
 'admin.orders.customer': ('العميل', 'Customer'),
 'admin.orders.placed': ('التاريخ', 'Date'),
 'admin.orders.total': ('الإجمالي', 'Total'),
 'admin.orders.status': ('الحالة', 'Status'),
 'admin.orders.items': ('الأصناف', 'Items'),
 'admin.orders.open': ('افتح', 'Open'),
 'admin.orders.empty': ('مفيش طلبات بالفلتر ده.', 'No orders match this filter.'),
 'admin.orders.notFound': ('الطلب مش موجود.', 'That order is not here.'),
 'admin.orders.placedAt': ('اتعمل في {date}', 'Placed {date}'),
 'admin.orders.back': ('كل الطلبات', 'All orders'),
 'admin.orders.timeline': ('مسار الطلب', 'Order timeline'),
 'admin.orders.payment': ('الدفع', 'Payment'),
 'admin.orders.moved': ('اتحدثت حالة الطلب.', 'Order status updated.'),
 'admin.orders.cancel': ('إلغاء الطلب', 'Cancel order'),
 'admin.orders.noActions': ('مفيش إجراء متاح للطلب ده.', 'No action is available for this order.'),
 'admin.orders.move.CONFIRMED': ('تأكيد', 'Confirm'),
 'admin.orders.move.PROCESSING': ('تحت التحضير', 'Start processing'),
 'admin.orders.move.SHIPPED': ('تم الشحن', 'Mark shipped'),
 'admin.orders.move.DELIVERED': ('تم التسليم', 'Mark delivered'),
 'admin.products.title': ('المنتجات', 'Products'),
 'admin.products.body': ('عدّل الأسعار والمخزون وحالة النشر.', 'Edit prices, stock and publishing state.'),
 'admin.products.all': ('الكل', 'All'),
 'admin.products.active': ('نشط', 'Active'),
 'admin.products.draft': ('مسودة', 'Draft'),
 'admin.products.archived': ('مؤرشف', 'Archived'),
 'admin.products.search': ('اسم المنتج أو الكود', 'Product name or SKU'),
 'admin.products.product': ('المنتج', 'Product'),
 'admin.products.category': ('القسم', 'Category'),
 'admin.products.price': ('السعر', 'Price'),
 'admin.products.stock': ('المخزون', 'Stock'),
 'admin.products.status': ('الحالة', 'Status'),
 'admin.products.state.ACTIVE': ('نشط', 'Active'),
 'admin.products.state.DRAFT': ('مسودة', 'Draft'),
 'admin.products.state.ARCHIVED': ('مؤرشف', 'Archived'),
 'admin.products.empty': ('مفيش منتجات بالفلتر ده.', 'No products match this filter.'),
 'admin.products.notFound': ('المنتج مش موجود.', 'That product is not here.'),
 'admin.products.editBody': ('تعديل بيانات المنتج وأسعار المتغيرات والمخزون.', 'Edit the product, its variant prices and its stock.'),
 'admin.products.viewInStore': ('شوفه في المتجر', 'View in the store'),
 'admin.products.back': ('كل المنتجات', 'All products'),
 'admin.products.details': ('بيانات المنتج', 'Product details'),
 'admin.products.name': ('الاسم', 'Name'),
 'admin.products.description': ('الوصف', 'Description'),
 'admin.products.brand': ('الماركة', 'Brand'),
 'admin.products.featured': ('منتج مميز', 'Featured'),
 'admin.products.skuLabel': ('الكود', 'SKU'),
 'admin.products.variants': ('المتغيرات', 'Variants'),
 'admin.products.variantsHint': ('كل متغير ليه سعره ومخزونه. التعديل بيتحفظ لكل متغير لوحده.', 'Each variant carries its own price and stock, saved one at a time.'),
 'admin.products.stockCount': ('{count} متاح', '{count} in stock'),
 'admin.products.salePrice': ('سعر الخصم', 'Sale price'),
 'admin.products.images': ('الصور', 'Images'),
 'admin.products.imagesHint': ('الصور دي بتتبدل من الـAPI. أرخص متغير: {price}.', 'Images are managed through the API. Cheapest variant: {price}.'),
 'admin.products.saved': ('اتحفظ.', 'Saved.'),
}

def q(value: str) -> str:
    return "'" + value.replace('\\', '\\\\').replace("'", "\\'") + "'"

idx = text.index('  en: {\n')
ar_body = text[:idx]
rest = text[idx:]
end = rest.index('\n  },\n} as const;')
en_body = rest[:end + 5]
tail = rest[end + 5:]

blocks = {'ar': ar_body, 'en': en_body}
missing = {'ar': [], 'en': []}

for block in ('ar', 'en'):
    for key, pair in T.items():
        value = pair[0] if block == 'ar' else pair[1]
        pattern = re.compile(r"^(\s*)'" + re.escape(key) + r"':\s*.*?,$", re.M)
        if pattern.search(blocks[block]):
            blocks[block] = pattern.sub(lambda m, v=value, k=key: f"{m.group(1)}'{k}': {q(v)},", blocks[block])
        else:
            missing[block].append((key, value))


def insert_missing(body: str, items) -> str:
    if not items:
        return body
    cut = body.rindex('\n  },')
    added = ''.join(f"\n    '{k}': {q(v)}," for k, v in items)
    return body[:cut] + added + body[cut:]


ar_body = insert_missing(blocks['ar'], missing['ar'])
en_body = insert_missing(blocks['en'], missing['en'])

open(path, 'w', encoding='utf-8').write(ar_body + en_body + tail)
print('ok, inserted ar:', len(missing['ar']), 'en:', len(missing['en']))
