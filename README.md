# tdlove v1 (giai đoạn 1)

1. Tạo project tại supabase.com, chạy `supabase/schema.sql` trong SQL Editor, rồi lần lượt `phase2.sql`, `phase2b.sql`, `phase3.sql`, `phase4.sql` (bản vá bảo mật, bắt buộc), `phase5.sql` (hoàn thiện Chat), `phase6.sql` (Khoảnh khắc: media, album, tim, bình luận), `phase7.sql` (Nhật ký), `phase8_trc.sql` (Nhật ký riêng tư).
2. Auth > Providers > Email: tắt "Confirm email" (bản đầu, chỉ hai người dùng).
3. `cp .env.example .env.local`, điền URL và anon key (Project Settings > API).
4. `npm install && npm run dev`, mở http://localhost:3000.
5. Người thứ nhất bấm "Tạo Space mới", lấy mã mời ở Trang chủ gửi cho người kia ("Nhập mã mời").
6. Deploy: đẩy lên GitHub, import vào Vercel, thêm hai biến môi trường như bước 3.

## Gọi thoại/video (CALL-01..04)

- Cần HTTPS (Vercel/Cloudflare Pages có sẵn) để trình duyệt cho dùng micro/camera.
- Gọi qua 4G cần TURN: điền `NEXT_PUBLIC_TURN_URL`, `NEXT_PUBLIC_TURN_USER`, `NEXT_PUBLIC_TURN_PASS` (xem `.env.example`). Thiếu TURN thì chỉ gọi chắc chắn được khi hai máy cùng Wi-Fi.
- Cuộc gọi đến chỉ hiện khi app đang mở (gọi khi app đóng là CALL-05, chưa làm).
- Bật loa ngoài: Chrome Android chọn được thiết bị âm thanh ra; Safari iOS không cho web chọn loa, hệ điều hành tự quyết định.
- Cách test: mở hai máy (một Wi-Fi, một 4G), bấm Gọi/Video ở màn hình Chat.

## Khoảnh khắc (MOM-01..11)

- Chạy `supabase/phase6.sql` (an toàn khi chạy lại; tự chuyển ảnh cũ trong `moments.photos` sang bảng `media`).
- Ảnh: tối đa 20 tệp/khoảnh khắc, mỗi ảnh gốc ≤ 15 MB, tự resize 1600px + tạo thumbnail 480px. Ngày chụp và GPS lấy từ EXIF (iOS có thể ẩn GPS tùy tùy chọn khi chọn ảnh).
- Video: ≤ 3 phút, tải bằng giao thức resumable (TUS), có tiến độ, mất mạng thì chờ và tải tiếp. Giới hạn dung lượng mặc định 50 MB vì gói Supabase miễn phí không nhận tệp lớn hơn; sau khi lên gói Pro và nâng giới hạn trong Storage settings, đặt `NEXT_PUBLIC_MAX_VIDEO_MB=200`. Chưa nén video ở máy (trình duyệt di động không làm ổn định được).
- Thùng rác: `/moments/trash`, giữ 30 ngày, quá hạn tự xóa (cả tệp trong Storage) mỗi lần mở trang Khoảnh khắc hoặc thùng rác.
- Chọn địa điểm/tìm tên dùng OpenStreetMap Nominatim (miễn phí, chỉ gọi khi bấm Tìm hoặc chọn điểm).

## Nhật ký (DIARY-01..03)

- Chạy `supabase/phase7.sql` (SAU `phase6.sql`, chạy lại vẫn an toàn): thêm `moment_id`, `plan_id`, `updated_at` cho `diary_entries`, bảng `diary_media` (ảnh đính kèm, tối đa 10 ảnh/bài) và hàm `on_this_day`.
- Ảnh nhật ký dùng chung bucket `media` với Khoảnh khắc: tự resize 1600px + thumbnail 480px, mỗi ảnh gốc ≤ 15 MB.
- Chỉ tác giả được sửa/xóa bài của mình (RLS + quyền cột). Bài đã sửa hiện "đã sửa".
- Lọc theo tháng và tâm trạng, tìm kiếm theo tiêu đề/nội dung (chạy ở máy chủ, tải dần 20 bài mỗi lần khi cuộn). Gắn bài với một Khoảnh khắc hoặc Kế hoạch.
- Nhắc lại kỷ niệm (DIARY-02): Trang chủ hiện nhật ký và Moment của đúng ngày này các năm trước; thông báo đẩy gửi trong cùng hàm `anniversary` mỗi sáng. Sau khi chạy `phase7.sql` hãy deploy lại: `supabase functions deploy anniversary`.

## Đánh giá và ảnh cho Quán muốn thử (WISH-01..02)

- Chạy `supabase/phase9.sql` (SAU `phase8_trc.sql`, chạy lại vẫn an toàn) **trước khi** đưa bản app mới lên Vercel. Thêm cột `review`, `visited_on` cho `wishlist_places` và bảng `wishlist_media` (ảnh của quán).
- Luồng: thêm quán vào danh sách → đi ăn → bấm "Chưa đến" (đổi thành "Đã đến") → form đánh giá tự mở: chọn ngày, chấm 1–5 sao, viết đánh giá, tải ảnh. Sau đó bấm "Sửa đánh giá / ảnh" để chỉnh lại bất cứ lúc nào.
- Ảnh: tối đa 10 ảnh mỗi quán, mỗi ảnh gốc ≤ 15 MB, tự resize 1600px + thumbnail 480px, dùng chung bucket `media` với Khoảnh khắc và Nhật ký. Bấm ảnh để xem toàn màn hình.
- Danh sách quán là chung của hai người nên cả hai đều viết/sửa đánh giá và thêm/gỡ ảnh được. Xóa quán thì ảnh của quán cũng bị xóa khỏi Storage.

## Vòng quay chọn món (WHEEL-01..02)

- Chạy `supabase/phase10.sql` (SAU `phase9.sql`, chạy lại vẫn an toàn) **trước khi** đưa bản app mới lên Vercel. Thêm bảng `food_options` (món trong vòng) và `food_spins` (lịch sử quay), cả hai bật realtime.
- Vào Kế hoạch → "Quay món" (hoặc từ trang Quán muốn thử). Hai người cùng thêm/xóa món, 2–12 món, không trùng tên. Món "nên thử" của các quán chưa đến hiện sẵn dưới dạng gợi ý bấm để thêm.
- Bấm "Quay!": app chọn món trúng ngẫu nhiên (bộ sinh số của trình duyệt, mỗi món xác suất bằng nhau) rồi quay vòng dừng đúng ô đó. Kết quả lưu vào "Các lần quay gần đây" nên người kia thấy ngay; hiệu ứng quay chỉ chạy trên máy người bấm.
- Đang quay thì các ô được giữ nguyên, kể cả khi người kia thêm/xóa món cùng lúc. Máy bật "giảm chuyển động" thì kết quả hiện ngay, không quay.

## Nhật ký riêng tư (DIARY-04)

- Chạy `supabase/phase8_trc.sql` (SAU `phase7.sql`, chạy lại vẫn an toàn) **trước khi** đưa bản app mới lên Vercel, rồi `supabase functions deploy anniversary`.
- Trong form viết/sửa có công tắc "🔒 Chỉ mình tôi xem". Bài riêng tư và ảnh đính kèm bị ẩn khỏi người kia ngay ở cơ sở dữ liệu (RLS), không chỉ ở giao diện; chỉ tác giả bật/tắt được.
- Bài riêng tư không bao giờ được đẩy vào thông báo "Ngày này năm trước" của người kia; tác giả vẫn thấy nó ở Trang chủ của mình.
- Bản vá `phase17.sql` khóa quyền đọc bucket `media` theo bản ghi metadata còn nhìn thấy được. Ảnh nhật ký riêng tư không còn được liệt kê/ký URL bởi thành viên còn lại; URL mới có TTL mặc định 5 phút và cache tách theo tài khoản. URL đã phát hành bởi phiên bản cũ có thể còn hiệu lực tới hết hạn cũ (tối đa 1 giờ).

## Đăng xuất, đổi mật khẩu, quên mật khẩu (AUTH-04)

- Không có file SQL mới, chỉ cần deploy lại app. **Nhưng phải cấu hình Supabase** (Auth), nếu không "Quên mật khẩu" sẽ không chạy:
  1. Auth > URL Configuration: đặt **Site URL** là địa chỉ thật (ví dụ `https://tdlove.vercel.app`) và thêm vào **Redirect URLs**: `https://tdlove.vercel.app/reset-password` và `http://localhost:3000/reset-password` (nếu test ở máy). Thiếu bước này link trong email sẽ về trang chủ thay vì trang đặt lại mật khẩu.
  2. Auth > SMTP Settings: **nên cấu hình SMTP riêng** (Resend, Brevo, Gmail SMTP…). Email mặc định của Supabase chỉ gửi rất ít thư mỗi giờ và có thể chỉ gửi tới email thành viên của dự án, nên người kia có thể không nhận được link.
  3. Auth > Providers > Email: nên đặt độ dài mật khẩu tối thiểu là 8 cho khớp với app (app đã kiểm tra ≥ 8 ký tự ở phía giao diện khi đổi/đặt lại).
- Quên mật khẩu: ở màn đăng nhập bấm "Quên mật khẩu?" → nhập email → nhận link → mở `/reset-password` → nhập mật khẩu mới. App luôn báo "nếu email đã có tài khoản thì đã gửi" để người lạ không dò được email nào đã đăng ký. Có đếm ngược 60 giây trước khi gửi lại.
- Đổi mật khẩu: Cài đặt > "Đổi mật khẩu", phải nhập đúng mật khẩu hiện tại. Sau khi đổi hoặc đặt lại, **các máy khác bị đăng xuất** (máy đang dùng vẫn giữ phiên). Nếu dùng app cài ở Màn hình chính trên iPhone, phiên ở đó tách khỏi Safari nên cần đăng nhập lại.
- Đăng xuất: chỉ đăng xuất máy đang bấm (`scope: 'local'`). Trước đây dùng mặc định của supabase-js nên đăng xuất ở điện thoại sẽ đăng xuất luôn máy tính.

## Hồ sơ cá nhân (AUTH-05)

- Không cần chạy thêm SQL: cột `profiles.avatar_url` và quyền sửa cột đã có từ `phase4.sql`.
- Cài đặt > Hồ sơ của mình: đổi/gỡ ảnh đại diện, sửa tên hiển thị (1–30 ký tự, tự bỏ khoảng trắng thừa). Ảnh gốc ≤ 15 MB, tự cắt vuông ở giữa và thu về tối đa 320 px; lưu trong bucket private `media` tại `<space>/avatars/`, mỗi lần đổi dùng tên tệp mới và xóa tệp cũ.
- Cài đặt > Ngày bắt đầu yêu: sửa được bất cứ lúc nào (không chọn ngày tương lai). Ngày này dùng chung cho cả Space nên người ấy cũng thấy ngày mới; Trang chủ, mốc kỷ niệm và thông báo nhắc đều tính lại từ ngày mới.
- Ảnh đại diện hiện ở Cài đặt, Trang chủ, đầu màn hình Chat và ghim trên Bản đồ; chưa có ảnh thì hiện chữ cái đầu của tên.
- Đăng ký (tạo/vào Space) cũng kiểm tra tên trước khi tạo tài khoản.

## Khóa app bằng PIN / sinh trắc học (AUTH-06)

- Không cần chạy thêm SQL. Cấu hình khóa lưu ở **máy này** (localStorage), không lên Supabase: mỗi điện thoại tự đặt PIN riêng.
- Bật ở Cài đặt > Khóa app: PIN 4–6 số (từ chối 0000, 1234…), chọn tự khóa lại sau khi thoát app: ngay lập tức / 1 / 5 / 15 phút, nút "Khóa ngay". Khi app khóa, các trang vẫn nằm yên phía sau (giữ tin đang soạn); cuộc gọi đến vẫn hiện để không lỡ.
- PIN chỉ lưu dạng băm PBKDF2 kèm salt. Nhập sai 5, 7, 9 lần thì phải chờ 30 giây, 2 phút, 10 phút; sai 10 lần thì app đăng xuất khỏi máy này (phải đăng nhập lại bằng mật khẩu, PIN bị xóa). "Quên PIN?" trên màn hình khóa làm đúng như vậy.
- Sinh trắc học (Face ID / vân tay / khóa màn hình của máy) dùng WebAuthn, chỉ hiện nút khi máy hỗ trợ; phải đặt PIN trước và PIN luôn dùng được thay thế. Trên iPhone, mở app từ Màn hình chính (HTTPS). Safari iOS chỉ cho gọi sinh trắc học sau một lần bấm nút nên không tự hiện như Android.
- Đây là khóa màn hình để người khác cầm máy đang mở app không xem được, **không phải mã hóa dữ liệu**: phiên đăng nhập vẫn nằm trong trình duyệt của máy. Vừa đăng nhập bằng mật khẩu (hoặc đặt lại mật khẩu qua email) thì không bị hỏi PIN.
- Tắt sinh trắc học chỉ quên khóa trong app; khóa (passkey) đã tạo vẫn nằm trong danh sách mật khẩu/passkey của máy, xóa trong cài đặt của máy nếu muốn.

## Lịch sử hành trình (MAP-07)

- Chạy `supabase/phase11.sql` (SAU `phase10.sql`, chạy lại vẫn an toàn) **trước khi** đưa bản app mới lên Vercel. Thêm bảng `trips` (mỗi lần ghi là một hành trình) và `location_history` (các điểm), có RLS.
- Mặc định **không lưu gì**. Chỉ khi vào Bản đồ > Ghi lại hành trình > Bắt đầu ghi mới có dữ liệu (NFR-03). Có thể gắn với một Kế hoạch, đặt tên tùy ý.
- Mỗi người chỉ ghi một hành trình tại một thời điểm. Thanh "Đang ghi hành trình" luôn hiện ở đầu mọi màn hình khi đang ghi, bấm Dừng ở đâu cũng được; chuyển sang tab Chat/Khoảnh khắc không làm mất điểm.
- Chỉ ghi khi app đang mở (giới hạn của trình duyệt). Mặc định giữ màn hình sáng khi ghi (Wake Lock; có ô để tắt cho đỡ tốn pin). App đóng quá 2 giờ thì hành trình tự dừng, đủ 6000 điểm cũng tự dừng. Điểm được lọc (bỏ sai số trên 80 m, bỏ lúc đứng yên, bỏ nhiễu nhảy vọt) và gửi lên mỗi ~20 giây; mất mạng thì giữ trong máy và gửi sau.
- Hành trình chỉ chủ của nó xem được. Bấm "Cho người ấy xem" thì người ấy xem được đường đi (tắt lại bất cứ lúc nào). Xóa từng hành trình hoặc xóa tất cả hành trình đã ghi; xóa là xóa hết các điểm. Xóa Kế hoạch thì hành trình vẫn còn, chỉ gỡ liên kết.
- Bảng dữ liệu khác so với mô hình khái niệm trong SRS: `plan_id` nằm ở `trips` (một hành trình gồm nhiều điểm), không lặp lại ở từng điểm.

## Hộp thời gian (CAPSULE-01..04)

- Chạy `supabase/phase12.sql` trong SQL Editor (sau phase11.sql). File tạo bảng, hàm `create_capsule`/`open_capsule` và bucket riêng `capsules`; chạy lại vẫn an toàn.
- Thư và ảnh bị khóa ở server tới ngày mở (RLS dùng đồng hồ của Postgres), người nhận chỉ thấy lời gợi ý và số ngày còn lại.
- Báo "mở được rồi" qua thông báo đẩy: deploy lại Edge Function `anniversary` (`supabase functions deploy anniversary`). Hàm này chạy mỗi sáng 8h nên thông báo đến vào sáng ngày mở.
- Cách test nhanh: chôn một hộp mở ngày mai, rồi trong SQL Editor chạy `update capsules set unlock_at = now() - interval '1 minute';` và tải lại trang bằng máy của người nhận.

## Giải trí: clip TikTok gửi cho nhau (ENT-01..05)

Người này gửi link clip TikTok, người kia mở ra **xem ngay trong app** (trình phát nhúng chính thức của TikTok). App không tải hay lưu video của TikTok, chỉ lưu mã video, caption và tên tác giả (lấy qua oEmbed chính thức). Không có feed cuộn của TikTok; clip đã xóa hoặc đặt riêng tư thì trình phát sẽ báo lỗi, bấm "Mở trong TikTok" để thử lại.

Cài đặt (làm **trước khi** đưa bản app mới lên Vercel):

1. Chạy `supabase/phase13.sql` trong SQL Editor (sau phase12.sql, chạy lại vẫn an toàn). Tạo bảng `clips`, `share_tokens`, hàm `open_clip`/`create_share_token`/`revoke_share_token`, có RLS.
2. Deploy Edge Function **không bắt JWT** (để Phím tắt iPhone gọi được bằng mã gửi nhanh): `supabase functions deploy clip --no-verify-jwt`. Hàm tự xác thực bằng mã gửi nhanh hoặc JWT của người đăng nhập. Thông báo đẩy dùng chung các secret VAPID đã đặt ở `supabase/functions/README.md`; chưa đặt thì vẫn gửi được clip, chỉ không có thông báo.
3. Trang chủ có thẻ "Giải trí" (đếm clip chưa xem), trang là `/fun`.

Cách gửi clip (từ dễ tới khó):

- **Dán trong app:** trong TikTok bấm Chia sẻ > Sao chép liên kết, mở app > Giải trí > "Dán link đã sao chép và gửi". Máy hỏi quyền đọc bộ nhớ tạm thì bấm Cho phép (iPhone hiện nút "Dán" một lần mỗi lượt).
- **Chia sẻ thẳng từ TikTok bằng Phím tắt (iPhone):** vào Giải trí > "Gửi nhanh từ TikTok" > Tạo mã gửi nhanh, sao chép mã và địa chỉ. Mở app **Phím tắt** > dấu **+** > đặt tên "Gửi cho anh", rồi thêm:
  1. Bấm biểu tượng (i) ở đáy > bật **Hiện trong Bảng chia sẻ** > loại đầu vào chỉ chọn **URL** và **Văn bản**.
  2. Hành động **Lấy nội dung của URL**: URL = địa chỉ đã sao chép; bấm Hiện thêm > Phương thức **POST**; Tiêu đề: thêm `x-share-token` = mã đã sao chép; Nội dung yêu cầu = **JSON**, thêm khóa **url** (kiểu Văn bản) = biến **Đầu vào phím tắt**.
  3. Hành động **Lấy giá trị từ từ điển** (khóa `message`) từ kết quả bước 2, rồi **Hiện thông báo** với giá trị đó. Khi gửi được sẽ báo "Đã gửi cho …", lỗi thì báo lý do.
  4. Dùng: trong TikTok bấm Chia sẻ > cuộn hàng biểu tượng > **Gửi cho anh**.
- Mã gửi nhanh là bí mật như mật khẩu: chỉ lưu bản băm trên server, tạo mã mới thì mã cũ hết hiệu lực, có nút "Tắt gửi nhanh". Hàm chỉ đi theo link thuộc tên miền `tiktok.com` (kể cả link rút gọn `vm.tiktok.com`).

Cách test: gửi một clip từ máy này, máy kia phải thấy thẻ clip hiện ra (realtime), có nhãn "Mới", bấm vào xem được và nhãn đổi thành "Đã xem" ở máy người gửi. Trình phát nhúng cần HTTPS (Vercel có sẵn). Chưa chạy thử trên Supabase thật.

### Giải trí tương tác: cảm xúc, bình luận, yêu thích, xem cùng nhau (phase14)

Mở một clip trong Giải trí sẽ có thêm:

- **Thả cảm xúc** (❤️ 😂 😮 🥺 🔥 🙈): mỗi người một cảm xúc cho mỗi clip, bấm lại để gỡ. Cả hai cùng thả thì clip được gắn 💞. Máy kia nhận thông báo đẩy (trừ khi đang xem cùng nhau).
- **Bình luận** dưới từng clip, hiện ngay ở máy kia, xóa được bình luận của chính mình.
- **Yêu thích** (⭐) chung cho cả hai, có bộ lọc Tất cả / Chưa xem / Yêu thích ở đầu danh sách.
- **Nhắn kèm khi gửi clip**: ô lời nhắn và vài câu nhắn nhanh, hiện trên thẻ clip và ở trình xem.
- **Xem cùng nhau**: bấm "Rủ … xem cùng", máy kia nhận lời rủ (thẻ ở đầu trang Giải trí hoặc thông báo đẩy, bấm vào là vào thẳng phòng). Ai bấm phát, tạm dừng hay tua thì máy kia theo; thả cảm xúc thì bay lên trên video của cả hai. Có nút "Kéo … về chỗ mình" để ép đồng bộ lại. Điều khiển trình phát qua `postMessage` chính thức của TikTok (play, pause, seekTo), chỉ chạy khi cả hai cùng mở clip đó, không có video nào đi qua server.

Cài đặt (theo thứ tự, **trước khi** đưa bản app mới lên Vercel):

1. Chạy `supabase/phase14.sql` trong SQL Editor (sau phase13.sql, chạy lại vẫn an toàn). Thêm cột `reactions`, `starred`, `comments` cho `clips`, bảng `clip_comments`, hàm `react_clip`/`star_clip`, và tạo lại hai chính sách `call_rt_read`/`call_rt_write` để kênh `together-<space>` dùng được (kênh `call-` và `typing-` vẫn giữ nguyên).
2. Deploy lại hàm `push` vì đã thêm các loại thông báo mới: `supabase functions deploy push`. Hàm `clip` không đổi.

Cách test với hai máy: thả cảm xúc ở máy A, máy B thấy cảm xúc hiện trên thẻ clip. Viết bình luận ở B, A thấy ngay. Bấm "Rủ xem cùng" ở A, B thấy thẻ lời rủ, bấm Tham gia, rồi bấm phát ở A và xem B có phát theo, thử tua và thử thả cảm xúc. **Chưa chạy thử trên máy thật**; phần đồng bộ phát/tạm dừng/tua phụ thuộc cách trình phát của TikTok báo sự kiện. Nếu trình duyệt (nhất là iPhone) chặn tự phát, máy nhận sẽ hiện dòng nhắc "Chạm vào video để phát"; chạm một lần là các lần sau theo kịp.


## Khu cấp độ (bấm trái tim ở Trang chủ)

- **Hai nhân vật 3D nắm tay** (kéo ngang để xoay). Lần đầu mỗi người chọn mình là nhân vật nữ (trái) hay nam (phải); người ấy tự nhận nhân vật còn lại. Chưa mua món nào thì có nút "Đổi chỗ hai nhân vật".
- **Điểm chung + điểm riêng**: mỗi ngày bên nhau +10 điểm chung; mỗi ảnh gửi trong chat +2 điểm chung và +5 điểm riêng cho người gửi (tối đa 10 ảnh mỗi ngày mỗi người, tính theo giờ Việt Nam). Muốn đổi số thì sửa `level_rules()` trong `phase15.sql`, app tự hiển thị số mới.
- **Cấp độ** tính theo tổng điểm đã kiếm của cả hai (cấp 2 = 100, cấp 3 = 300, cấp 4 = 600...), nên tiêu điểm không làm tụt cấp.
- **Cửa hàng**: tóc, áo, quần/váy, giày, trang điểm, kính, mũ, dây chuyền/khăn. Bấm món để thử ngay trên nhân vật, bấm Mua để trả bằng điểm chung hoặc điểm riêng của mình; mua tặng người ấy được. Món cao cấp cần đủ cấp. Điểm, giá và cấp được server kiểm tra (không sửa được từ máy).
- Danh mục đồ nằm ở bảng `shop_items` (thêm món: thêm một dòng SQL và một dòng hình 3D trong `lib/shop.ts`, cùng id).

Cài đặt: chạy `supabase/phase15.sql` trong SQL Editor (sau phase14.sql, chạy lại vẫn an toàn) **trước khi** đưa bản app mới lên Vercel.

Cách test với hai máy: máy A chọn nhân vật, máy B vào là thấy mình đã có nhân vật còn lại. Gửi ảnh trong chat thì điểm tăng ở cả hai máy. Mua một món ở A, B thấy nhân vật đổi đồ ngay. Đã kiểm tra logic SQL trên Postgres thật (mua đủ/thiếu điểm, thiếu cấp, hai người tiêu cùng lúc) và dựng 3D thử bằng trình duyệt headless; chưa chạy trên Supabase thật.


## Bản vá bảo mật và Bản đồ Kỷ niệm (phase17)

- Sau khi đã chạy `supabase/phase16.sql`, chạy `supabase/phase17.sql` trong Supabase SQL Editor **trước khi deploy frontend**. Migration thay policy Storage rộng `media_all` bằng quyền đọc theo bản ghi đang được phép xem; quyền cập nhật/xóa được giới hạn theo tác giả hoặc nội dung dùng chung.
- Ảnh upload mới được đặt dưới `space_id/user_id/...`. Quyền sửa/xóa đối chiếu `owner_id` của Storage, thư mục user và bản ghi metadata (khi còn tồn tại), nên vẫn hỗ trợ các tệp cũ và giữ nguyên thứ tự xóa hiện tại. Cache URL ký được tách theo user để không dùng nhầm URL giữa hai phiên đăng nhập trên cùng trình duyệt.
- Bản đồ Kỷ niệm hiển thị cả kế hoạch có trạng thái `Đã đi`, ngoài kế hoạch `Đã chốt` có ngày kết thúc đã qua.
- Cập nhật framework: Next.js `15.5.29`, React/React DOM `19.3.1` và typings React `19.3.0`. Sau khi áp dụng mã nguồn, chạy `npm install` để đồng bộ `package-lock.json`, rồi `npm run build`.

## Vá C2: ảnh bìa kế hoạch (phase19)

- Sau `supabase/phase18.sql`, chạy `supabase/phase19.sql` trong Supabase SQL Editor. Migration thêm điều kiện `plans.cover_path` vào policy đọc/sửa/xóa Storage để người còn lại xem được ảnh bìa kế hoạch. Có thể chạy lại an toàn.

## Vá lỗi mức trung bình (phase20 đến phase23)

Chạy lần lượt trong Supabase SQL Editor, **sau `phase19.sql`**, rồi deploy frontend và Edge Functions. Tất cả đều chạy lại an toàn.

- `phase20.sql` (T4, T9): `spaces` chỉ còn sửa được cột `name` và `start_date`; trigger chặn ngày bắt đầu yêu ngoài khoảng 01/01/1950 đến hôm nay; `create_space` từ chối khi người gọi đã ở trong một Space.
- `phase21.sql` (T7): bảng `calls` và hàm `ringing_call()`, để bên nhận đang đóng app vẫn thấy cuộc gọi khi mở app từ thông báo đẩy.
- `phase22.sql` (T11b): `memory_places` không còn lặp toàn bộ đường đi ở dòng điểm cuối của hành trình.
- `phase23.sql` (T15, L3): cột `stops.end_time` và hàm `set_stop_vote` (bình chọn Thích/Không không ghi đè nhau).
- Deploy lại hàm: `supabase functions deploy anniversary`. Hàm này giờ **chỉ nhận khóa service_role** trong header `Authorization` (T8); lịch `pg_cron` ở `supabase/functions/README.md` đã gửi đúng khóa này. Nhắc thêm 7 ngày, kỷ niệm tháng và 29/02 (T2) cũng nằm trong hàm này.
- T9, bước làm tay: khi cả hai đã vào Space, vào Supabase > Authentication > Providers > Email và tắt **Allow new users to sign up**. Không có bước này thì ai biết địa chỉ site vẫn tạo được tài khoản mới.

## Trò chơi cho hai người (phase24)

Mở từ Trang chủ > **Trò chơi** (`/games`). Chín trò, chơi cùng lúc hoặc chơi dở rồi để đó, lúc nào rảnh người kia vào chơi tiếp:

- **Cờ bàn:** Cờ caro (bàn 15x15 hoặc 10x10, nối 5 quân).
- **Giấu thông tin:** Số bí mật (Bulls & Cows), Phá thuyền (mỗi người tự xếp đội tàu, người kia không thấy).
- **Bài:** Lật bài trí nhớ (đối kháng hoặc cùng đội), Bài cào (ba cào, tính nút), Xì dách 2 người (cái và con đổi vai).
- **Gắn kết:** Ai hiểu ai nhất (một người trả lời về mình, người kia đoán), Vẽ và đoán (vẽ trực tiếp), Thật hay thách (thẻ nhẹ nhàng, thân mật, sâu sắc).
- **Hộp quà thử thách** (`/games/rewards`): mỗi người tự viết sẵn các phần quà “mình sẽ làm cho người ấy”; người thắng một ván rút ngẫu nhiên một phần từ hộp của người kia.

Cách bật:

1. Supabase > SQL Editor, chạy `supabase/phase24.sql` (sau phase23, chạy lại nhiều lần vẫn an toàn). File này tạo bảng `games`, `game_secrets`, `game_vouchers`, các hàm luật chơi, thêm hai bảng vào Realtime và mở kênh `game-<space>` cho nét vẽ.
2. Muốn có thông báo đẩy “đến lượt bạn” và lời rủ chơi: deploy lại Edge Function `push` (`supabase functions deploy push`). Chưa deploy thì game vẫn chơi bình thường, chỉ không có thông báo. App chỉ gửi thông báo khi người kia không đang mở đúng ván đó, tối đa một lần mỗi 90 giây mỗi ván.
3. Không cần biến môi trường mới.

Thiết kế:

- Mọi luật chơi chạy ở **máy chủ** (hàm `security definer`): kiểm tra đúng lượt, đúng nước đi, chấm thắng thua. Trình duyệt chỉ đọc `games` (đẩy realtime) và gọi hàm; không ghi thẳng vào bảng.
- Thông tin phải giấu (tàu của mình, lá bài trên tay, số bí mật, đáp án, từ cần vẽ, vị trí lá bài úp) nằm trong `game_secrets`. Bảng này bật RLS và không có policy nào, nên trình duyệt không đọc được; chỉ hàm `game_my_secret` trả về đúng phần của người gọi. Xóa ván thì bí mật xóa theo.
- Mỗi trò có đúng một ván đang chơi trong một Space; cột `waiting` cho biết ai đang phải hành động (hiện ở Trang chủ và thông báo).
- Vẽ và đoán: nét vẽ đi qua kênh broadcast, không lưu lại; vào muộn hoặc mở lại thì xin người vẽ gửi lại nét. Từ khóa chỉ nằm trong `game_secrets`, đáp án được so ở máy chủ (không phân biệt hoa thường và dấu).
- Thêm trò mới: thêm tên vào `check` của `games.kind` và các hàm luật trong SQL, viết một component trong `components/games/`, đăng ký ở `lib/games/types.ts` và `app/(app)/games/[id]/page.tsx`. Nội dung (câu hỏi, từ, thẻ, gợi ý quà) nằm ở `lib/games/content.ts`, sửa không cần đụng máy chủ.

Chạy thử luật chơi trên Postgres thường (không cần Supabase): tạo một database rỗng rồi chạy lần lượt `supabase/tests/phase24_stub.sql`, `supabase/phase24.sql`, `phase24_test_1.sql`, `phase24_test_2.sql`, `phase24_test_rls.sql` bằng `psql -v ON_ERROR_STOP=1 -f`. Mỗi bài kiểm tra in `NOTICE: ... ok` khi qua.

## Thông báo, trả lời bình luận, GIF (phase25)

Ba thứ mới cho Khoảnh khắc và Chat:

- **Thông báo khi người ấy đăng khoảnh khắc mới hoặc bình luận**: có chuông 🔔 ở Trang chủ và Khoảnh khắc (hiện số chưa đọc), bấm vào là mở thẳng khoảnh khắc đó. Đang mở app thì có thẻ thông báo nổi ở đầu màn hình; khoảnh khắc chưa xem có nhãn "Mới" trong danh sách. Đóng app thì có thông báo đẩy (cần bật ở Cài đặt > Bật thông báo như trước). Đang xem đúng khoảnh khắc đó thì không báo thừa.
- **Chế độ trả lời bình luận**: bấm "Trả lời" dưới một bình luận, ô nhập chuyển sang "Trả lời …" (có nút × để hủy). Câu trả lời hiện thụt vào dưới bình luận gốc; chỉ có **một cấp**, trả lời một câu trả lời thì tự gắn về bình luận gốc. Luồng dài chỉ hiện 2 câu mới nhất, bấm để xem hết. Xóa bình luận gốc thì các câu trả lời xóa theo (có hỏi lại).
- **GIF cho tin nhắn và bình luận**: nút **GIF** cạnh ô nhập (Chat và bình luận). Có **bộ sưu tập GIF chung** của hai người ("Của tụi mình"), bấm "＋ Tải GIF lên" để thêm GIF/WebP động từ máy (tối đa 8 MB, 5 tệp mỗi lần). Muốn tìm GIF có sẵn thì thêm khóa GIPHY (bên dưới), sẽ có tab "Tìm GIF", bấm ★ trên một GIF để lưu vào bộ sưu tập.

Cài đặt (theo thứ tự, **trước khi** đưa bản app mới lên Vercel):

1. Supabase > SQL Editor, chạy `supabase/phase25.sql` (sau phase24, chạy lại nhiều lần vẫn an toàn). File này: thêm cột trả lời/GIF cho `moment_comments` và `messages`; tạo bảng `gifs` và bucket riêng `gifs`; tạo bảng `notifications` cùng hai trigger (khoảnh khắc mới, bình luận mới) và bật realtime cho nó.
2. Deploy lại Edge Function `push` để có thông báo đẩy cho khoảnh khắc và bình luận: `supabase functions deploy push`. Chưa deploy thì thông báo trong app (chuông, thẻ nổi) vẫn chạy, chỉ không có thông báo đẩy khi đóng app.
3. (Không bắt buộc) Tìm GIF trên GIPHY: tạo khóa tại developers.giphy.com, đặt `NEXT_PUBLIC_GIPHY_KEY` ở Vercel và `.env.local`, rồi deploy lại. Khóa này nằm trong mã chạy ở trình duyệt nên đặt đúng loại khóa web của GIPHY, đừng dùng khóa riêng tư. Thiếu khóa thì ẩn tab "Tìm GIF".

Thiết kế:

- Thông báo trong app do **trigger ở cơ sở dữ liệu** tạo, nên không phụ thuộc trình duyệt người gửi có kịp gọi hàm hay không. Trình duyệt chỉ được đọc, đánh dấu đã đọc (cột `read_at`) và xóa thông báo của chính mình; không ai tự tạo hay sửa nội dung thông báo được.
- GIF có hai nguồn: tệp tải lên (`gif_path`, nằm trong bucket private `gifs`, đọc bằng link ký 6 giờ) hoặc link GIPHY (`gif_url`). Cơ sở dữ liệu chỉ nhận link `https` đúng tên miền `media*.giphy.com` / `i.giphy.com`, và đường dẫn tệp phải nằm trong thư mục Space của người gửi, nên không chèn được link hay tệp tùy ý vào tin nhắn.
- Bucket `gifs` chỉ cho đọc và thêm, **không sửa/xóa**, để tin nhắn cũ không bị mất GIF. Gỡ một GIF khỏi bộ sưu tập chỉ bỏ nó khỏi danh sách chọn; tệp vẫn nằm trong Storage (mỗi tệp ≤ 8 MB).
- Dùng GIPHY nghĩa là trình duyệt gọi `api.giphy.com` và tải ảnh từ `media*.giphy.com` (kèm chữ "Powered by GIPHY" theo điều khoản của họ). Chỉ gửi từ khóa tìm, không gửi gì khác của hai đứa.

Chạy thử SQL trên Postgres thường (không cần Supabase): tạo một database rỗng rồi chạy `psql -v ON_ERROR_STOP=1 -f supabase/tests/phase25_stub.sql -f supabase/phase25.sql -f supabase/tests/phase25_test.sql` từ thư mục gốc dự án. Kiểm tra trigger thông báo, trả lời một cấp, ràng buộc GIF, quyền truy cập bảng/Storage, và chạy lại không nhân đôi trigger; cuối cùng in `ALL phase25 tests passed`.

## Mẫu photobooth và Góc Photobooth (phase26)

**Mẫu đã lưu.** Ở Photobooth, làm xong một bố cục (frame, màu nền, sticker, chữ, các ô ảnh) thì bấm "💾 Lưu làm mẫu". Mẫu là của chung hai người. Lần sau chọn mẫu ở mục "Mẫu của hai đứa" là vào **chế độ mẫu**: khung và sticker bị khóa, chỉ cần thêm ảnh vào các ô (ảnh đang chọn tự điền theo thứ tự, kéo ảnh trong ô để chọn phần giữ). Bấm "Chỉnh sửa mẫu" để mở khóa, rồi "Cập nhật mẫu này" hoặc "Lưu thành mẫu mới". Chỉ người tạo mới sửa/xóa được mẫu của mình.

**Góc Photobooth** (`/photobooth/gallery`, có ở Trang chủ và đầu trang Photobooth). Đăng thành phẩm bằng "💞 Đăng lên Góc chung", hoặc đăng mẫu khi lưu mẫu (tích ô "Đăng mẫu này…"). Mỗi bài có thả tim, bình luận và trả lời một cấp. Bài mẫu có nút "Dùng mẫu này" mở thẳng Photobooth ở chế độ mẫu; bài thành phẩm có nút "Tải ảnh". Người đăng sửa tên/ghi chú, xóa bài của mình. Có thông báo trong app (chuông) khi người kia đăng bài hoặc bình luận.

Cách bật:
1. Supabase > SQL Editor, chạy `supabase/phase26.sql` (sau phase25, chạy lại nhiều lần vẫn an toàn). File này: tạo bucket riêng `pbooth` (private, thư mục `<space_id>/<user_id>/`), bảng `pb_templates`, `pb_posts`, `pb_hearts`, `pb_comments` (RLS theo Space), mở rộng `notifications` với 3 loại mới và bật realtime.
2. Triển khai lại app. Chưa chạy SQL thì Photobooth vẫn dùng bình thường, chỉ báo "chưa bật được mẫu đã lưu".

Lưu ý: thông báo đẩy (push) ra máy chưa có cho phần này vì Edge Function `push` chỉ biết các loại thông báo cũ; thông báo trong app (chuông, toast) thì có.

Chạy thử SQL trên Postgres thường: tạo database rỗng rồi chạy `psql -v ON_ERROR_STOP=1 -f supabase/tests/phase25_stub.sql -f supabase/phase25.sql -f supabase/phase26.sql -f supabase/tests/phase26_test.sql` từ thư mục gốc dự án; cuối cùng in `ALL phase26 tests passed`.

## tdlove v2 (theo SRS cải tiến)

Các thay đổi của v2 làm theo 4 giai đoạn trong SRS. Phần SQL nằm ở `supabase/phase27.sql` trở đi; chạy lần lượt **sau `phase26.sql`**, **trước khi** đưa bản app mới lên Vercel. Tất cả chạy lại nhiều lần vẫn an toàn.

### Giai đoạn 1: Nền tảng

- **Một bộ token thiết kế** (UI-01): mọi màu, chữ, bóng nằm ở `app/tokens.css`. `globals.css` (bố cục) và `skin.css` (giao diện hồng) không còn tự khai báo biến.
- **Font tự host** (UI-02): Quicksand và Mali lấy từ gói `@fontsource`, không gọi Google Fonts nữa. Mất mạng vẫn đúng font.
- **Thông báo nổi và hộp xác nhận** (UI-07): bỏ hết `alert()`/`confirm()` của trình duyệt. Dùng `toast('…')`, `toast.err('…')`, `await ask('Xóa…?')` trong `lib/toast.ts`; giao diện ở `components/Toaster.tsx`.
- **Hoàn tác** (UX-06): xóa Khoảnh khắc không hỏi nữa mà cho "Hoàn tác" 5 giây (vẫn vào thùng rác 30 ngày như cũ). Xóa nhật ký cũng có Hoàn tác (`undoable()` trong `lib/toast.ts`: ẩn ngay, 5 giây sau mới xóa thật).
- **Khung chờ** (UI-06): mở app, Trang chủ, Hộp thời gian, Giải trí hiện khung xám nhấp nháy đúng hình nội dung thay cho chữ "Đang tải…".
- **Trang chủ một lời gọi** (UX-01): chạy `supabase/phase27.sql` để có hàm `home_summary(d)`; Trang chủ gọi 1 lần thay cho 8 truy vấn và nhớ kết quả lần trước trong máy để mở là thấy ngay. Chưa chạy SQL thì app tự dùng cách cũ.
- **Lưu nháp** (UX-04): ô Chat, bài nhật ký mới và thư Hộp thời gian tự lưu nháp trong máy; mở lại thấy dòng "Đã mở lại bản nháp chưa lưu · Bỏ nháp".
- **Dọn dự án** (NFR-08): các tệp `.patch`, script vá cũ và PDF yêu cầu chuyển vào `docs/`; thêm `npm run typecheck` và GitHub Actions (`.github/workflows/build.yml`) chạy kiểm tra kiểu + build mỗi lần push.

### Giai đoạn 2: Điều hướng, chế độ tối, chia sẻ, thông báo

- **Chế độ tối "Đêm hồng"** (UI-03): Cài đặt > Giao diện chọn Sáng / Tối / Theo máy (lưu ở từng máy). Màu tối nằm ở cuối `app/tokens.css`, phần ghi đè những chỗ còn viết cứng màu ở `app/dark.css`. Màn hình mới chỉ cần dùng `var(--…)` là tự có chế độ tối.
- **Thanh điều hướng mới** (UI-05): 4 tab (Trang chủ, Khoảnh khắc, Chat, Bản đồ) + tab **Thêm** mở bảng lưới mọi khu chức năng. Chấm đỏ có số trên tab Chat (tin chưa đọc) và tab Thêm (clip, ván, hộp thời gian đang chờ). Danh mục các khu nằm ở `lib/sections.ts`.
- **Trang chủ mới** (UI-04): thẻ "Đang chờ bạn" gom tin nhắn, hộp thời gian, ván cờ, clip mới (chỉ hiện khi có việc), rồi mốc sắp tới, chuyến đi, ngày này năm trước, và lưới lối tắt "Góc của hai đứa" thay cho danh sách 9 dòng.
- **Màu thanh trạng thái** (UI-11): `theme_color` trong manifest và trong trang dùng chung một màu, đổi theo sáng/tối.
- **Chia sẻ vào tdlove** (UX-02): trên Android/máy tính, sau khi cài app ra màn hình chính, tdlove có trong bảng Chia sẻ. Link TikTok → gửi clip; ảnh/video → lưu thành Khoảnh khắc hoặc gửi qua Chat; link Google Maps → thêm vào Quán muốn thử; chữ khác → Chat. iPhone chưa hỗ trợ tính năng này cho web app (vẫn dùng Phím tắt như cũ).
- **Cài đặt thông báo** (UX-10): Cài đặt > "Nhận thông báo đẩy về" bật/tắt từng nhóm (Tin nhắn, Khoảnh khắc, Gắn kết, Trò chơi, Giải trí, Photobooth, Nhắc kỷ niệm) và đặt giờ yên tĩnh. Cuộc gọi luôn được báo. Bài mới và bình luận ở Góc Photobooth giờ cũng có thông báo đẩy.

Cài đặt cho giai đoạn 2: chạy lại `supabase/phase27.sql` (đã thêm bảng `notif_prefs`, hàm `notif_allowed`), rồi deploy lại hai hàm `supabase functions deploy push` và `supabase functions deploy anniversary`. Chưa deploy thì thông báo vẫn gửi như cũ, chỉ chưa tôn trọng cài đặt mới.

### Giai đoạn 3: Gắn kết hằng ngày

- **Chạm "Nhớ em"** (NEW-01): ở Trang chủ, **nhấn giữ** trái tim to 0,6 giây (chạm nhẹ vẫn mở khu cấp độ). Máy người kia rung theo nhịp tim, tim bay lên từ dưới màn hình và có nút "Chạm lại". App đóng thì nhận thông báo đẩy, tối đa 1 thông báo mỗi 5 phút (các lần chạm sau được gộp, ví dụ "đã chạm vào tim bạn 4 lần"). Trang chủ hiện số lần chạm hôm nay của mỗi người.
- **Câu hỏi mỗi ngày** (NEW-02, `/daily`): mỗi ngày (theo giờ Việt Nam) Space nhận một câu từ ngân hàng 90 câu (vui, kỷ niệm, tương lai, sâu sắc; sửa/thêm ở cuối `phase29.sql`). **Câu trả lời của người kia bị khóa ở máy chủ cho tới khi mình trả lời** (bảng `daily_answers` không có policy đọc, chỉ hàm trả về). Chuỗi ngày tính khi cả hai cùng trả lời, được "đóng băng" 1 ngày trống mỗi tuần. Có "Sổ câu hỏi" xem lại các ngày trước. Mỗi ngày cả hai cùng trả lời +5 điểm chung.
- **Tâm trạng hôm nay** (NEW-03): thẻ ở Trang chủ, 8 cảm xúc + 1 dòng ghi chú, có công tắc "🔒 Chỉ mình tôi" (chặn ở cơ sở dữ liệu). Cảm xúc hiện thành huy hiệu nhỏ trên ảnh đại diện. Người kia chọn Mệt/Căng thẳng/Buồn/Giận thì máy mình nhận thông báo và Shiba gợi ý hỏi thăm. Trang `/mood` có lịch tháng đặt cảm xúc hai người cạnh nhau.
- **Cùng nhau làm** (NEW-05, `/bucket`): danh sách việc muốn làm cùng nhau, chia nhóm, 40 gợi ý bấm thêm nhanh. Mỗi người thả tim việc mình muốn; việc cả hai cùng thích (💞) lên đầu. "Lên kế hoạch" tạo Kế hoạch mới; đánh dấu xong thì +20 điểm chung và có nút "Lưu khoảnh khắc" (khoảnh khắc được gắn lại vào việc đó).
- **Làm quen lần đầu** (UX-09): ai chưa có ngày bắt đầu yêu hoặc chưa chọn nhân vật sẽ thấy 3 bước (ngày yêu, nhân vật, thông báo + hướng dẫn thêm ra màn hình chính trên iPhone). Có nút Bỏ qua, xong một lần là thôi.
- **Shiba hiểu chuyện hơn** (UX-12): nhắc câu hỏi hôm nay (và khi người kia đã trả lời), chuỗi ngày sắp đứt, người kia đang buồn/mệt; thỉnh thoảng giới thiệu tính năng mới.

Cài đặt cho giai đoạn 3 (theo thứ tự): chạy `supabase/phase28.sql` rồi `supabase/phase29.sql` (phase29 thay `home_summary`, `level_rules`, `level_stats` bằng bản mới; mọi quy tắc điểm cũ giữ nguyên), rồi deploy lại hàm `supabase functions deploy push` (thêm thông báo chạm, câu hỏi, tâm trạng, Cùng nhau làm; thuộc nhóm "Gắn kết" trong cài đặt thông báo).

### Giai đoạn 4: Mở rộng

- **Tổng kết tháng/năm** (NEW-04, `/wrapped`): chuỗi thẻ kiểu stories (chạm phải/trái hoặc phím mũi tên): tin nhắn, giờ hay nhắn, khoảnh khắc, nơi đã đến, món vòng quay chọn nhiều nhất, tỉ số trò chơi, cú chạm, tâm trạng. Thẻ cuối lưu ảnh 1080×1920 (điện thoại thì mở bảng Chia sẻ). Đầu tháng (ngày 1–7) tự mở tổng kết tháng trước.
- **Huy hiệu** (NEW-06, `/badges`): 15 huy hiệu (100/365/1000 ngày, số khoảnh khắc, số nơi, thắng caro, chuỗi câu hỏi, việc cùng làm, cú chạm, thư, bài hát…), tính lại từ dữ liệu thật mỗi lần mở (`achievements()`), không có bảng riêng nên không thể ghi sai. Tên và biểu tượng ở `lib/badges.ts`.
- **Thư "Mở khi…"** (NEW-07, `/letters`): viết sẵn cho người ấy (mở khi buồn, khi nhớ, khi giận nhau, khi mất ngủ…). Người nhận thấy phong bì có dấu niêm, mở lúc nào cũng được; mở lần đầu thì người viết nhận thông báo. Khác Hộp thời gian ở chỗ không hẹn ngày.
- **Thư tay** (NEW-08): nút ✍️ trong Chat mở tờ giấy có dòng kẻ để viết/vẽ bằng ngón tay (4 màu mực, 3 cỡ nét, hoàn tác). Gửi đi thành tin nhắn ảnh đặc biệt, hiện là phong bì "chạm để mở".
- **Lịch chung** (NEW-09, `/calendar`): một lịch tháng gộp Kế hoạch, Ngày đặc biệt, kỷ niệm tháng/năm, mốc ngày, ngày mở Hộp thời gian, hạn việc Cùng nhau làm. Nút "Thêm vào lịch điện thoại" xuất tệp `.ics` 12 tháng tới (ngày lặp hằng năm dùng RRULE, có nhắc trước).
- **Trạng thái "Đang…"** (NEW-10): ở đầu Chat chọn Đang ngủ / làm việc / học / đi đường / ăn / tập / Rảnh nè; tự hết hạn (ngủ 8 giờ, làm 4 giờ…). Trạng thái người ấy hiện ở đầu Chat và dưới tên ở Trang chủ.
- **Nhạc của hai đứa** (NEW-11, `/songs`): lưu link YouTube/Spotify, nghe bằng trình phát nhúng chính thức (không tải tệp nhạc), ghim "Bài hôm nay".
- **Tìm kiếm chung** (UX-08, `/search`, nút 🔎 ở Trang chủ): tìm trong Khoảnh khắc, Nhật ký, tin nhắn, Kế hoạch, Quán muốn thử, Cùng nhau làm. Gõ không dấu vẫn ra ("ho tay" → "Hồ Tây"). Chạy bằng quyền người gọi nên nhật ký riêng tư của người kia không bao giờ hiện.
- **Màn hình rộng** (UI-08): từ 900 px (máy tính, iPad ngang) thanh điều hướng thành cột bên trái, bảng chọn và hộp xác nhận nằm giữa màn hình (`app/wide.css`).
- **Trang trí theo dịp** (UI-09): Tết (3 ngày, có sẵn ngày Tết âm lịch đến 2032), Valentine, 8/3, 20/10, Giáng sinh, năm mới, ngày kỷ niệm năm: một lượt hạt rơi 10 giây (một lần mỗi ngày) và dòng chúc ở Trang chủ. Tắt ở Cài đặt > Giao diện.
- **Khả năng tiếp cận** (UI-10): đã chạy axe-core (chuẩn WCAG 2 A/AA) trên 16 màn hình ở cả chế độ sáng và tối, sửa hết lỗi tìm thấy: tương phản chữ link (token `--link`), vai trò ARIA của lịch, ô tin nhắn không còn lồng nút trong nút (thêm nút ⋯ cho bàn phím/trình đọc màn hình).
- **Lối tắt trên icon app** (UX-03): nhấn giữ icon tdlove (Android, máy tính) có Nhắn tin, Lưu khoảnh khắc, Câu hỏi hôm nay, Chạm "Nhớ em".
- **Gửi khi mất mạng** (UX-05): tin nhắn chữ gửi lúc mất mạng hiện "⏳ Đang chờ mạng" và tự gửi theo đúng thứ tự khi có mạng lại (lưu trong máy, đóng app vẫn còn).
- **Vuốt để trả lời** (UX-07): trên điện thoại, vuốt một tin sang phải để trả lời; rung nhẹ khi chọn.
- **Cuộc gọi khi app đóng** (UX-11): đã có từ `phase21.sql` (thông báo đẩy cuộc gọi + `ringing_call()`); v2 thêm: cuộc gọi luôn được báo kể cả trong giờ yên tĩnh.

Cài đặt cho giai đoạn 4: chạy `supabase/phase30.sql` (sau `phase29.sql`), rồi `supabase functions deploy push` (thêm thông báo thư, mở thư, bài hát).

Chưa làm trong v2 (để lần sau): tách `app/(app)/map/page.tsx` (844 dòng) thành các tệp nhỏ hơn 400 dòng (NFR-08), kéo xuống để làm mới, gắn bài hát vào Khoảnh khắc từ giao diện (cột `songs.moment_id` đã có), huy hiệu mở khóa đồ trong Cửa hàng, chạy Lighthouse trên bản deploy thật.

### Bảng tin, Story, Reels (kiểu Facebook)

Khu mới ở `/feed` (ô đầu tiên của lưới Trang chủ, tab Thêm, có chấm số bài mới). Chỉ hai người trong Space thấy.

- **Bảng tin**: ô "Bạn đang nghĩ gì?" đăng chữ, tối đa 10 ảnh/video (video ≤ 3 phút), cảm xúc ("đang cảm thấy…"), nơi chốn. Bài chỉ có chữ ngắn (≤ 150 ký tự) chọn được 8 nền màu. Lưới ảnh như Facebook (1 to; 2 chia đôi; 3 = 1 to + 2 nhỏ; 4+ có "+N"), chạm để xem toàn màn hình. Khoảnh khắc mới cũng hiện xen trong Bảng tin. Cuộn tới cuối tự nạp thêm; bài mới của người ấy đến lúc đang xem thì hiện nút "↑ Có bài mới".
- **Cảm xúc**: chạm "Thích" là 👍; **nhấn giữ** (máy tính: rê chuột) để chọn 7 cảm xúc 👍 ❤️ 🥰 😆 😮 😢 😡; chạm lại để bỏ.
- **Bình luận** trả lời được một cấp, hiện ngay bên máy kia (realtime). Chủ bài xóa được mọi bình luận dưới bài của mình.
- Sửa/xóa bài của mình (xóa có Hoàn tác 5 giây). "Gửi" nhắc lại bài trong Chat. Bài của mình hiện "Bình đã xem" khi người ấy đã lướt qua.
- **Story (tin 24 giờ)**: hàng tin ở đầu Bảng tin và Trang chủ, viền màu khi có tin chưa xem. Tạo tin bằng ảnh/video (≤ 30 giây, thêm chữ lên ảnh) hoặc tin chữ trên nền màu. Trình xem toàn màn hình: thanh tiến độ, chạm phải/trái để qua tin, **giữ để dừng**, vuốt xuống để đóng, thả cảm xúc nhanh, trả lời (gửi vào Chat). Tin của mình hiện người ấy đã xem lúc nào và thả gì. Hết 24 giờ, người ấy không xem được nữa (chặn ở cơ sở dữ liệu, cả tệp ảnh); mình xem lại trong **Kho tin**.
- **Reels** (`/feed/reels`): video dọc ≤ 90 giây, cuộn từng cái toàn màn hình; video đang hiện tự phát, lướt đi thì dừng; **nhấn đúp để thả tim**; nút bên phải: cảm xúc, bình luận, gửi vào Chat, bật/tắt tiếng. Đăng từ nút 🎬 ở Bảng tin hoặc bật "Đăng dạng Reel" khi bài có đúng một video.
- **Thông báo**: chuông 🔔 trong app (bài mới, reel, bình luận, trả lời, cảm xúc, tin mới, cảm xúc vào tin) và thông báo đẩy nhóm mới **Bảng tin** trong Cài đặt > Nhận thông báo đẩy.

Cài đặt: chạy `supabase/phase31.sql` (sau `phase30.sql`; thay `home_summary` bằng bản có số bài/tin mới, thêm nhóm `feed` vào cài đặt thông báo), rồi `supabase functions deploy push`. Ảnh/video nằm chung bucket `media` (thư mục `<space>/<user>/feed/`); phase31 chỉ **thêm** một policy đọc, không sửa policy cũ.

Kiểm thử: chạy như giai đoạn 4 rồi thêm `-f supabase/phase31.sql -f supabase/tests/phase31_test.sql`; cuối cùng in `ALL phase31 tests passed`.

### Quẹt cùng chọn, 2 phút thật, thú cưng chung, Bảng ghim, các kiểu chạm (phase32)

Năm tính năng học từ các app hẹn hò/mạng xã hội, đều có ô ở lưới Trang chủ (lưới giờ có 12 ô, Photobooth quay lại).

- **Quẹt cùng chọn** (`/swipe`, kiểu Tinder): 5 bộ thẻ (Hẹn hò, Ở nhà, Ăn gì, Đi xa, Xem gì; khoảng 125 thẻ) và thêm được thẻ riêng. Kéo thẻ sang phải là thích, sang trái là bỏ qua (máy tính: phím mũi tên); lọc theo chi phí; ↶ quay lại lượt vừa rồi. Người kia **không biết mình quẹt gì** (cơ sở dữ liệu chỉ cho đọc lượt của chính mình); chỉ khi **cả hai cùng thích** mới hiện màn hình "Hai đứa cùng muốn!" ở cả hai máy, kèm nút **Lên kế hoạch** (tạo kế hoạch) hoặc **Thêm vào Cùng nhau làm**. Tab "💞 Đã match" giữ mọi ý tưởng trùng nhau.
- **2 phút thật** (`/real`, kiểu BeReal): mỗi ngày một giờ ngẫu nhiên (9:00–21:30, giờ Việt Nam) cả hai cùng nhận thông báo "⏰ 2 phút thật!" và có 2 phút để chụp. Một lần bấm chụp camera sau rồi tự đổi sang camera trước; máy không mở được camera thì chọn hai ảnh. Đăng trễ vẫn được nhưng ghi "Trễ N phút". **Chỉ thấy ảnh người kia sau khi mình đã đăng** (khóa ở cơ sở dữ liệu, cả tệp ảnh); giờ của hôm nay cũng không lộ trước. Chạm ảnh nhỏ để đổi ảnh lớn/nhỏ; xem lại những ngày trước; chụp lại được trong ngày.
- **Thú cưng chung** (`/pet`, kiểu Finch/Tamagotchi): một bé Shiba 3D hai đứa cùng nuôi, đặt tên được. Độ **no** và **vui** giảm dần theo giờ. Cho ăn, chơi ném bóng (nghỉ 20 phút), xoa đầu, tắm (12 giờ một lần). Thức ăn: 2 phần mỗi ngày, thêm khi trả lời câu hỏi hôm nay, đăng 2 phút thật, đăng bài/khoảnh khắc. Cả hai cùng làm một việc trong 10 phút là **cùng chăm**: hiệu quả gấp rưỡi, điểm gấp đôi. Lên cấp theo điểm. Shiba ở Trang chủ nhắc khi bé đói.
- **Bảng ghim** (Trang chủ, kiểu Locket): vẽ tay một nét hoặc viết một mẩu giấy nhắn ghim lên Trang chủ, người kia mở app là thấy ngay (có thông báo). Người kia thả ♥ một lần (hoặc nhấn đúp vào ghim).
- **Các kiểu chạm**: ngoài nhấn giữ trái tim ("Nhớ"), hàng nút 🤗 Ôm, 😘 Hôn, 🤏 Véo má, 🤭 Cù lét ở Trang chủ. Máy người kia rung theo nhịp riêng của từng kiểu, hiện biểu tượng tương ứng và có nút đáp lại cùng kiểu.

Cài đặt:
1. Chạy `supabase/phase32.sql` (sau `phase31.sql`; thay `home_summary` bằng bản có 2 phút thật, thú cưng, ghim, số match; chỉ **thêm** một policy đọc ảnh, không sửa policy cũ).
2. `supabase functions deploy push` (thêm các loại thông báo mới) và `supabase functions deploy real` (gửi thông báo "2 phút thật").
3. Thêm lịch chạy `tdlove-real` mỗi 5 phút theo bước 7 trong `supabase/functions/README.md`. Chưa thêm lịch thì vẫn dùng được nhưng không có thông báo đúng giờ (mở `/real` vẫn thấy tới giờ chưa).

Kiểm thử: chạy như phase31 rồi thêm `-f supabase/phase32.sql -f supabase/tests/phase32_test.sql`; cuối cùng in `ALL phase32 tests passed`.

### Kiểm thử SQL của v2

Tạo một database rỗng trên Postgres thường rồi chạy từ thư mục gốc dự án:

```
psql -v ON_ERROR_STOP=1 -f supabase/tests/phase25_stub.sql -f supabase/tests/v2_stub.sql -f supabase/phase27.sql -f supabase/tests/phase27_test.sql
```

Mỗi phần qua sẽ in `NOTICE: … ok`, cuối cùng in `ALL phase27 tests passed`.

Giai đoạn 3 (cần thêm `phase15.sql` cho phần điểm cấp độ):

```
psql -v ON_ERROR_STOP=1 -f supabase/tests/phase25_stub.sql -f supabase/tests/v2_stub.sql -f supabase/phase15.sql -f supabase/phase27.sql -f supabase/phase28.sql -f supabase/phase29.sql -f supabase/tests/phase29_test.sql
```

Kiểm tra: giới hạn thông báo chạm, tâm trạng riêng tư, câu trả lời bị khóa tới khi mình trả lời, Space khác không thấy gì, chuỗi ngày có đóng băng, quyền cột của danh sách Cùng nhau làm, điểm cấp độ, `home_summary` bản mới. Cuối cùng in `ALL phase28-29 tests passed`.

Giai đoạn 4: chạy như giai đoạn 3 rồi thêm `-f supabase/phase30.sql -f supabase/tests/phase30_test.sql` ở cuối. Kiểm tra thư "Mở khi…" (chỉ người nhận mở được, không sửa được thư người khác), chặn link nhạc lạ, trạng thái tự hết hạn và không sửa thẳng được, tìm kiếm không dấu và không lộ nhật ký riêng tư, tổng kết và huy hiệu. Cuối cùng in `ALL phase30 tests passed`.
