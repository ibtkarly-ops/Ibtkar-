// Generated from the app's notification map (CTN) and dictionaries. Re-generate when a notification type is added.
/** type -> [hash route, suffix]. A route ending with '/' takes the notification body (a site id) and then the suffix. */
export const LINKS: Record<string, [string, string]> = {
 "contract_v2": [
  "#/app/contracts/",
  ""
 ],
 "contract_approved_v2": [
  "#/app/contracts/",
  ""
 ],
 "contract_ready": [
  "#/app/contracts",
  ""
 ],
 "contract_approved": [
  "#/app/contracts",
  ""
 ],
 "contract_signed_admin": [
  "#/admin/contracts",
  ""
 ],
 "contract_delivered_admin": [
  "#/admin/contracts",
  ""
 ],
 "contract_rejected_admin": [
  "#/admin/contracts",
  ""
 ],
 "contract_delivery_failed": [
  "#/admin/contracts",
  ""
 ],
 "contract_signed": [
  "#/admin/contracts",
  ""
 ],
 "payment_approved": [
  "#/app/sites",
  ""
 ],
 "new_order": [
  "#/app/site/",
  "/orders"
 ],
 "new_booking": [
  "#/app/site/",
  "/bookings"
 ],
 "new_quote": [
  "#/app/site/",
  "/bookings"
 ],
 "quote_response": [
  "#/app/site/",
  "/bookings"
 ],
 "edit_paid": [
  "#/app/site/",
  "/requests"
 ],
 "edit_quoted": [
  "#/app/site/",
  "/requests"
 ],
 "edit_rejected": [
  "#/app/site/",
  "/requests"
 ],
 "edit_needs_price": [
  "#/admin/requests",
  ""
 ],
 "edit_awaiting_payment": [
  "#/admin/requests",
  ""
 ],
 "server_down": [
  "#/admin/ops",
  ""
 ],
 "server_recovered": [
  "#/admin/ops",
  ""
 ],
 "server_healed": [
  "#/admin/ops",
  ""
 ],
 "service_down": [
  "#/admin/ops",
  ""
 ],
 "sub_order_new": [
  "#/admin/subs",
  ""
 ],
 "sub_receipt_new": [
  "#/admin/subs",
  ""
 ],
 "service_receipt_new": [
  "#/admin/services",
  ""
 ],
 "service_paid": [
  "#/app/services",
  ""
 ],
 "service_receipt_bad": [
  "#/app/services",
  ""
 ],
 "service_done": [
  "#/app/services",
  ""
 ],
 "service_rejected": [
  "#/app/services",
  ""
 ],
 "sub_activated": [
  "#/app/billing",
  ""
 ],
 "sub_expiring": [
  "#/app/billing",
  ""
 ],
 "sub_expired": [
  "#/app/billing",
  ""
 ],
 "sub_switch_new": [
  "#/admin/subs",
  ""
 ],
 "sub_switched": [
  "#/app/billing",
  ""
 ],
 "sub_order_rejected": [
  "#/app/billing",
  ""
 ]
};

/** type -> readable title in each language (what the bell shows inside the site). */
export const TEXTS: Record<string, { ar: string; en: string }> = {
 "contract_v2": {
  "ar": "عقد جديد بانتظار توقيعك",
  "en": "A new contract is waiting for your signature"
 },
 "contract_approved_v2": {
  "ar": "تم اعتماد عقدك",
  "en": "Your contract was approved"
 },
 "contract_ready": {
  "ar": "لديك عقد ينتظر توقيعك",
  "en": "You have a contract waiting for your signature"
 },
 "contract_approved": {
  "ar": "تم اعتماد عقدك",
  "en": "Your contract has been approved"
 },
 "contract_signed_admin": {
  "ar": "عميل وقّع عقداً",
  "en": "A customer signed a contract"
 },
 "contract_delivered_admin": {
  "ar": "تم تسليم عقد للعميل",
  "en": "A contract was delivered to the customer"
 },
 "contract_rejected_admin": {
  "ar": "عميل رفض عقداً",
  "en": "A customer rejected a contract"
 },
 "contract_delivery_failed": {
  "ar": "تعذّر تسليم عقد لموقع جاهز",
  "en": "Could not deliver a contract to a ready site"
 },
 "contract_signed": {
  "ar": "عقد موقّع بانتظار الاعتماد",
  "en": "Signed contract awaiting approval"
 },
 "payment_approved": {
  "ar": "تم اعتماد دفعتك",
  "en": "Your payment was approved"
 },
 "new_order": {
  "ar": "طلب جديد",
  "en": "New order"
 },
 "new_booking": {
  "ar": "حجز جديد",
  "en": "New booking"
 },
 "new_quote": {
  "ar": "طلب عرض سعر جديد",
  "en": "New quote request"
 },
 "quote_response": {
  "ar": "ردّ العميل على عرض السعر",
  "en": "Customer answered a quote"
 },
 "edit_paid": {
  "ar": "تم اعتماد دفعة التعديل — طبّقه الآن",
  "en": "Your edit payment was approved — apply it now"
 },
 "edit_quoted": {
  "ar": "تم تأكيد سعر طلب التعديل",
  "en": "The price of your edit request was confirmed"
 },
 "edit_rejected": {
  "ar": "تم رفض طلب التعديل",
  "en": "Your edit request was rejected"
 },
 "edit_needs_price": {
  "ar": "تعديل بانتظار تأكيد السعر",
  "en": "An edit is waiting for a price"
 },
 "edit_awaiting_payment": {
  "ar": "تعديل معتمد بانتظار دفع العميل",
  "en": "An accepted edit is waiting for the customer's payment"
 },
 "server_down": {
  "ar": "خادم متوقف",
  "en": "Server down"
 },
 "server_recovered": {
  "ar": "عاد الخادم للعمل",
  "en": "Server is back"
 },
 "server_healed": {
  "ar": "أصلحتُ خدمة تلقائياً",
  "en": "A service was fixed automatically"
 },
 "service_down": {
  "ar": "خدمة لا تعمل",
  "en": "A service is down"
 },
 "sub_order_new": {
  "ar": "طلب اشتراك جديد",
  "en": "New plan order"
 },
 "sub_receipt_new": {
  "ar": "واصل دفع جديد بانتظار المراجعة",
  "en": "New payment receipt awaiting review"
 },
 "service_receipt_new": {
  "ar": "واصل دفع جديد لطلب دومين أو إيميل",
  "en": "New payment receipt for a domain or email request"
 },
 "service_paid": {
  "ar": "تم تأكيد دفعك وبدأنا تنفيذ طلبك",
  "en": "Your payment is confirmed and we started your request"
 },
 "service_receipt_bad": {
  "ar": "الواصل غير واضح، أعد رفعه من فضلك",
  "en": "The receipt is not clear, please upload it again"
 },
 "service_done": {
  "ar": "تم تنفيذ طلبك",
  "en": "Your request is done"
 },
 "service_rejected": {
  "ar": "تعذّر تنفيذ طلبك",
  "en": "We could not fulfil your request"
 },
 "sub_activated": {
  "ar": "تم تفعيل اشتراكك",
  "en": "Your plan is active"
 },
 "sub_expiring": {
  "ar": "اشتراكك سينتهي قريباً",
  "en": "Your plan ends soon"
 },
 "sub_expired": {
  "ar": "انتهى اشتراكك",
  "en": "Your plan has ended"
 },
 "sub_switch_new": {
  "ar": "طلب تبديل باقة جديد",
  "en": "New plan change request"
 },
 "sub_switched": {
  "ar": "تم تبديل باقتك",
  "en": "Your plan has changed"
 },
 "sub_order_rejected": {
  "ar": "لم تتم الموافقة على طلبك",
  "en": "Your request was not approved"
 }
};
