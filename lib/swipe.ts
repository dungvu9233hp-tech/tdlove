// Quẹt cùng chọn (phase32.sql): kho thẻ có sẵn, tự viết cho tdlove. Mã thẻ (id) cố định, KHÔNG đổi khi sửa chữ,
// vì lượt quẹt và "match" lưu theo mã. Thêm thẻ: thêm dòng với mã mới.
// c = chi phí (0 miễn phí, 1 rẻ, 2 vừa, 3 sang), w = thời gian ('n' ngắn vài giờ, 'b' nửa ngày, 'd' cả ngày hoặc hơn)
export type Card = { id: string; t: string; e: string; n?: string; c: 0 | 1 | 2 | 3; w: 'n' | 'b' | 'd' }
export type DeckKey = 'date' | 'home' | 'food' | 'trip' | 'movie'

export const DECKS: Record<DeckKey, { l: string; e: string; hint: string }> = {
  date: { l: 'Hẹn hò', e: '💑', hint: 'Đi chơi đâu, làm gì cùng nhau' },
  home: { l: 'Ở nhà', e: '🏠', hint: 'Hẹn hò tại nhà, không cần ra đường' },
  food: { l: 'Ăn gì', e: '🍜', hint: 'Hôm nay ăn gì đây?' },
  trip: { l: 'Đi xa', e: '🧳', hint: 'Chuyến đi tiếp theo' },
  movie: { l: 'Xem gì', e: '🎬', hint: 'Tối nay xem kiểu phim nào' },
}

const D = (id: string, e: string, t: string, c: Card['c'], w: Card['w'], n?: string): Card => ({ id, e, t, c, w, n })

export const CARDS: Record<DeckKey, Card[]> = {
  date: [
    D('d01', '🧺', 'Picnic ở công viên', 1, 'b', 'Mang đồ ăn nhà làm, trải bạt dưới gốc cây'),
    D('d02', '⛰️', 'Leo núi ngắm bình minh', 1, 'd', 'Dậy thật sớm, mang áo khoác'),
    D('d03', '🎤', 'Hát karaoke hai người', 2, 'n'),
    D('d04', '🎳', 'Chơi bowling', 2, 'n'),
    D('d05', '🖼️', 'Đi bảo tàng hoặc triển lãm', 1, 'b'),
    D('d06', '🚲', 'Đạp xe quanh hồ', 0, 'n', 'Đi lúc sáng sớm hoặc chiều mát'),
    D('d07', '🎢', 'Công viên giải trí', 3, 'd'),
    D('d08', '🎨', 'Lớp vẽ tranh / làm gốm', 2, 'b', 'Mỗi người làm một món tặng nhau'),
    D('d09', '☕', 'Đi một quán cà phê chưa từng đến', 1, 'n'),
    D('d10', '🌃', 'Ngắm thành phố về đêm trên tầng cao', 2, 'n'),
    D('d11', '🛍️', 'Đi chợ đêm ăn vặt', 1, 'n'),
    D('d12', '📸', 'Chụp ảnh photobooth ngoài tiệm', 1, 'n'),
    D('d13', '🎬', 'Xem phim rạp ghế đôi', 2, 'n'),
    D('d14', '🎯', 'Escape room giải đố', 2, 'n'),
    D('d15', '🏊', 'Đi bơi', 1, 'n'),
    D('d16', '🧗', 'Leo tường nhân tạo', 2, 'n'),
    D('d17', '🌸', 'Đi vườn hoa / đồi hoa theo mùa', 1, 'b'),
    D('d18', '🎶', 'Nghe nhạc acoustic ở quán', 2, 'n'),
    D('d19', '🛶', 'Chèo thuyền kayak / thiên nga', 1, 'n'),
    D('d20', '📚', 'Hẹn ở hiệu sách, chọn sách cho nhau', 1, 'n', 'Mỗi người mua tặng nhau một cuốn'),
    D('d21', '🍰', 'Đi workshop làm bánh', 2, 'b'),
    D('d22', '🌅', 'Ngắm hoàng hôn ở bờ sông', 0, 'n'),
    D('d23', '🎮', 'Quán game / arcade', 2, 'n'),
    D('d24', '🧖', 'Đi spa / massage đôi', 3, 'b'),
    D('d25', '🐾', 'Cà phê mèo hoặc chó', 1, 'n'),
    D('d26', '🏕️', 'Cắm trại một đêm', 2, 'd'),
    D('d27', '⛪', 'Dạo phố cổ, chụp ảnh kiến trúc', 0, 'b'),
    D('d28', '🎆', 'Đi xem pháo hoa / lễ hội', 0, 'n'),
    D('d29', '🍷', 'Bữa tối nến ở nhà hàng đẹp', 3, 'n'),
    D('d30', '🤝', 'Làm tình nguyện một buổi', 0, 'b'),
  ],
  home: [
    D('h01', '🍳', 'Cùng nấu một món mới', 1, 'n', 'Chọn công thức chưa ai nấu bao giờ'),
    D('h02', '🎬', 'Đêm phim, tắt đèn, bắp rang', 0, 'n'),
    D('h03', '🧩', 'Ghép tranh 1000 mảnh', 1, 'd'),
    D('h04', '💆', 'Massage cho nhau', 0, 'n'),
    D('h05', '🎲', 'Đêm board game', 0, 'n'),
    D('h06', '🕯️', 'Bữa tối nến tại nhà', 1, 'n'),
    D('h07', '🌱', 'Cùng trồng cây ban công', 1, 'n'),
    D('h08', '🎨', 'Vẽ chân dung nhau', 0, 'n', 'Càng xấu càng vui'),
    D('h09', '📷', 'Xem lại ảnh cũ của hai đứa', 0, 'n'),
    D('h10', '🧁', 'Làm bánh không cần lò', 1, 'n'),
    D('h11', '💃', 'Học nhảy theo video', 0, 'n'),
    D('h12', '🎧', 'Nghe một album từ đầu tới cuối', 0, 'n'),
    D('h13', '🏕️', 'Cắm trại trong phòng khách', 0, 'n', 'Dựng lều bằng chăn gối'),
    D('h14', '✍️', 'Viết thư tay cho nhau', 0, 'n'),
    D('h15', '🍜', 'Thi nấu mì gói ngon nhất', 0, 'n'),
    D('h16', '🧘', 'Tập yoga đôi', 0, 'n'),
    D('h17', '🎤', 'Karaoke tại nhà', 0, 'n'),
    D('h18', '🛁', 'Ngâm chân, đắp mặt nạ', 1, 'n'),
    D('h19', '🎮', 'Chơi game hai người', 0, 'n'),
    D('h20', '📺', 'Cày một mùa series', 0, 'd'),
    D('h21', '🍕', 'Tự làm pizza', 1, 'n'),
    D('h22', '🧹', 'Dọn nhà xong thưởng trà sữa', 1, 'b'),
    D('h23', '💬', 'Chơi bộ câu hỏi "hiểu nhau"', 0, 'n'),
    D('h24', '🎁', 'Làm quà handmade cho nhau', 1, 'b'),
    D('h25', '☕', 'Pha cà phê kiểu mới', 1, 'n'),
  ],
  food: [
    D('f01', '🍲', 'Lẩu', 2, 'n'), D('f02', '🍜', 'Phở', 1, 'n'), D('f03', '🥢', 'Bún chả', 1, 'n'), D('f04', '🍣', 'Sushi', 3, 'n'),
    D('f05', '🍖', 'Nướng BBQ', 2, 'n'), D('f06', '🍕', 'Pizza', 2, 'n'), D('f07', '🥘', 'Cơm tấm', 1, 'n'), D('f08', '🍝', 'Mì Ý', 2, 'n'),
    D('f09', '🦀', 'Hải sản', 3, 'n'), D('f10', '🌮', 'Món Mexico', 2, 'n'), D('f11', '🍛', 'Cà ri', 2, 'n'), D('f12', '🥟', 'Dimsum', 2, 'n'),
    D('f13', '🍔', 'Burger', 2, 'n'), D('f14', '🥗', 'Đồ chay', 1, 'n'), D('f15', '🍢', 'Ốc', 1, 'n'), D('f16', '🍗', 'Gà rán', 1, 'n'),
    D('f17', '🍚', 'Cơm gia đình', 1, 'n'), D('f18', '🥖', 'Bánh mì chảo', 1, 'n'), D('f19', '🍤', 'Món Thái', 2, 'n'), D('f20', '🥩', 'Bò bít tết', 3, 'n'),
    D('f21', '🍥', 'Mì cay Hàn Quốc', 1, 'n'), D('f22', '🍡', 'Ăn vặt vỉa hè', 0, 'n'), D('f23', '🧋', 'Trà sữa + bánh ngọt', 1, 'n'), D('f24', '🥞', 'Bánh xèo', 1, 'n'),
    D('f25', '🍠', 'Lẩu nấm', 2, 'n'), D('f26', '🐟', 'Bún cá', 1, 'n'), D('f27', '🦆', 'Vịt quay', 2, 'n'), D('f28', '🍨', 'Kem', 1, 'n'),
  ],
  trip: [
    D('t01', '🌲', 'Đà Lạt', 2, 'd'), D('t02', '🏖️', 'Nha Trang', 2, 'd'), D('t03', '🏮', 'Hội An', 2, 'd'), D('t04', '⛰️', 'Sa Pa', 2, 'd'),
    D('t05', '🛶', 'Ninh Bình', 1, 'd'), D('t06', '🌊', 'Phú Quốc', 3, 'd'), D('t07', '🏝️', 'Côn Đảo', 3, 'd'), D('t08', '🌁', 'Hà Giang', 2, 'd'),
    D('t09', '🌉', 'Đà Nẵng', 2, 'd'), D('t10', '🏯', 'Huế', 2, 'd'), D('t11', '⛵', 'Hạ Long', 2, 'd'), D('t12', '🌾', 'Mộc Châu', 1, 'd'),
    D('t13', '🐚', 'Quy Nhơn', 2, 'd'), D('t14', '🏜️', 'Mũi Né', 2, 'd'), D('t15', '🍃', 'Tam Đảo', 1, 'b'), D('t16', '🛵', 'Phượt xe máy gần nhà', 1, 'd'),
    D('t17', '🏞️', 'Cao Bằng', 2, 'd'), D('t18', '🥥', 'Miền Tây sông nước', 1, 'd'), D('t19', '🗻', 'Ba Vì', 1, 'b'), D('t20', '🏨', 'Staycation khách sạn trong thành phố', 2, 'd'),
    D('t21', '✈️', 'Đi nước ngoài lần đầu cùng nhau', 3, 'd'), D('t22', '🚂', 'Đi tàu hỏa Bắc Nam', 2, 'd'), D('t23', '🏡', 'Homestay giữa núi', 2, 'd'), D('t24', '🐠', 'Lặn ngắm san hô', 3, 'd'),
  ],
  movie: [
    D('m01', '😂', 'Hài nhẹ nhàng', 0, 'n'), D('m02', '😱', 'Kinh dị, tắt đèn', 0, 'n'), D('m03', '💕', 'Lãng mạn sướt mướt', 0, 'n'), D('m04', '🦸', 'Siêu anh hùng', 0, 'n'),
    D('m05', '🔍', 'Trinh thám phá án', 0, 'n'), D('m06', '🧚', 'Hoạt hình', 0, 'n'), D('m07', '🚀', 'Khoa học viễn tưởng', 0, 'n'), D('m08', '🎞️', 'Phim Việt mới', 0, 'n'),
    D('m09', '🇰🇷', 'Phim Hàn', 0, 'n'), D('m10', '🌏', 'Phim tài liệu thiên nhiên', 0, 'n'), D('m11', '🎵', 'Phim ca nhạc', 0, 'n'), D('m12', '🕵️', 'Hành động gay cấn', 0, 'n'),
    D('m13', '🍿', 'Phim cũ xem lại', 0, 'n'), D('m14', '😭', 'Phim khóc hết khăn giấy', 0, 'n'), D('m15', '🧠', 'Phim xoắn não', 0, 'n'), D('m16', '🏰', 'Thần thoại, phép thuật', 0, 'n'),
    D('m17', '📺', 'Một series ngắn', 0, 'd'), D('m18', '🎭', 'Phim chiếu rạp đang hot', 2, 'n'), D('m19', '🐉', 'Phim cổ trang', 0, 'n'), D('m20', '🎤', 'Show thực tế', 0, 'n'),
  ],
}

export const COST = ['Miễn phí', 'Rẻ', 'Vừa', 'Sang']
export const TIME: Record<string, string> = { n: 'Vài giờ', b: 'Nửa ngày', d: 'Cả ngày+' }
