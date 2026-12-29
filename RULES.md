# Luật của bản này

Server của trang gốc không xem được, nên đây là luật của riêng bản này, viết dựa trên những gì client gốc để lộ. Mô tả từng vai trò nằm ở trang `/roles`. Mã tương ứng ở `server/game.ts`.

## Một vòng

1. **Đêm.** Các vai trò lần lượt thức. Ai không tới lượt chỉ thấy "Làng đang ngủ". Vai trò đã chết hoặc bị khóa vẫn có khoảng chờ giả để không lộ thông tin.
2. **Bình minh.** Công bố người chết, rồi tới Thợ Săn bắn và trao huy hiệu nếu có. Mặc định không lật bài người chết, vai trò chỉ hiện khi hết ván. Chủ phòng có thể bật "Lật bài khi chết".
3. **Bầu Cảnh Sát Trưởng** ở vòng đầu, nếu phòng bật. Sau đó Bác Sĩ Pháp Y khám nghiệm nếu đêm qua có người chết.
4. **Thảo luận.** Đủ số người thật muốn kết thúc sớm thì chuyển sang bỏ phiếu.
5. **Bỏ phiếu treo cổ.** Phiếu công khai và không đổi được.

Một ván dài tối đa 40 vòng. Đến lúc đó không ai thắng.

### Thứ tự ban đêm

Kẻ Cắp, Thần Tình Yêu, Cô Gái Hoang Dã, Vệ Sĩ (bốn vai này chỉ thức đêm đầu), Quỷ Dữ, Phù Thủy Sói, Kẻ Bịt Miệng, Kẻ Phá Rối Phiếu, Kẻ Tẩy Trắng, Bảo Vệ, Bác Sĩ, Vong Hồn, Bé Đào, Tiên Tri, Thầy Bói, Thám Tử, Kẻ Thổi Sáo, Thần Chết, Yêu Tinh, Ma Sói Tàng Hình, bầy Sói cùng Cô Bé, Ma Sói Trắng (đêm chẵn), Nữ Phù Thủy.

### Thời gian

| Lượt | Giây |
| --- | --- |
| Xem bài, mỗi vai trò ban đêm, Thợ Săn | 25 |
| Bầy Sói | 40 |
| Bầu Cảnh Sát Trưởng | 40 |
| Bỏ phiếu treo cổ | 45 |
| Trao huy hiệu, khám nghiệm | 20 |
| Công bố kết quả | 8 |
| Thảo luận | theo cài đặt phòng |

Hết giờ thì lượt bị bỏ qua. Riêng các lựa chọn của đêm đầu, phát súng của Thợ Săn và việc trao huy hiệu được chọn ngẫu nhiên.

## Ai chết trong đêm

Server xử lý cuối đêm theo thứ tự:

1. Bẫy bắt Cô Bé.
2. Lượt cắn của bầy. Bình cứu hủy lượt cắn đầu tiên.
3. Ma Sói Tàng Hình, Ma Sói Trắng, bình độc.
4. Nọc Yêu Tinh từ đêm trước, nếu Yêu Tinh còn sống.
5. Bé Đào chết nếu chủ nhà là Sói hoặc đã chết.

Mỗi đòn lần lượt bị chặn bởi:

1. Phe Sói miễn nhiễm với đòn cắn của bầy và của Sói Tàng Hình.
2. Bé Đào vắng nhà (không tránh được Sói Trắng).
3. Bảo Vệ, Bác Sĩ (đòn cắn và nọc) và Vong Hồn (thêm bình độc).
4. Khiên của Phù Thủy Sói (Sói Trắng, bình độc, nọc).
5. Áo giáp.
6. Vệ Sĩ chết thay.
7. Mạng dự phòng của Già Làng, Ma Sói Hai Mạng và Thợ Săn Độc.

Thợ Săn không có lượt ban đêm. Khi chết vì bất cứ lý do gì, kể cả bị treo cổ, Thợ Săn chọn một người còn sống để chết cùng. Không gì cứu được người bị Thợ Săn bắn, kể cả áo giáp và mạng dự phòng. Người yêu chết theo cũng vậy.

## Bỏ phiếu

- Cần ít nhất một nửa tổng phiếu của những người còn quyền bỏ phiếu. Phiếu của Cảnh Sát Trưởng tính là hai.
- Hòa thì theo lựa chọn của Cảnh Sát Trưởng. Nếu không có, không ai bị treo.
- Người bị biểu quyết được xét lần lượt: Kẻ Chán Đời thắng ngay, Lãng Khách khiến phe Dân thắng ngay, khiên Phù Thủy Sói, áo giáp, Kẻ Khờ và Kẻ Ăn Hại mất quyền bỏ phiếu thay vì chết, Thợ Săn Độc mất một mạng.

## Điều kiện thắng

Xét sau khi mọi cái chết và phát súng đã xong. Điều kiện đứng trước được ưu tiên:

1. Ma Sói Bé bị treo cổ thì phe Sói thắng. Kẻ Báo Thù bị treo cổ thì không ai thắng.
2. Không còn ai sống thì không ai thắng.
3. Kẻ Thổi Sáo đã mê hoặc mọi người còn sống.
4. Thần Chết còn sống và đủ 3 điểm.
5. Hai người cuối cùng là cặp tình nhân khác phe.
6. Vai Trung Lập chơi một mình là người duy nhất còn sống.
7. Ma Sói Trắng là con sói cuối cùng và chỉ còn tối đa một người khác.
8. Hết Sói thì phe Dân thắng. Nếu Yêu Tinh còn sống thì ván tiếp tục. Nếu phe Dân cũng không còn ai thì không ai thắng.
9. Số Sói bằng hoặc nhiều hơn số người còn lại thì phe Sói thắng.

## Điểm

Thắng +20, thua −10. Còn sống +5, mỗi lần hạ gục +2, mỗi lần cứu +3. Điểm xếp hạng bắt đầu từ 1000 và chỉ đổi ở ván không có bot. Ai rời ván giữa chừng thì được bot chơi thay và luôn bị tính thua.
