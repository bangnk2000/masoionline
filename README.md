# Ma Sói tự host

Game Ma Sói nhiều người chơi trên trình duyệt: SvelteKit + Svelte 5 ở client, Node + Socket.IO + SQLite ở server, chạy trong một container.

## Chạy bằng Docker

```sh
docker compose up -d --build
```

Mở <http://localhost:3000>, nhập tên, tạo phòng và gửi đường dẫn phòng cho bạn bè. Muốn chơi thử một mình thì bấm **Thêm bot** trong phòng chờ.

Đổi cấu hình: `cp .env.example .env`, sửa rồi chạy lại lệnh trên.

| Biến | Mặc định | Tác dụng |
| --- | --- | --- |
| `PORT` | `3000` | Cổng mở trên máy |
| `ADMIN_PASSWORD` | trống | Mật khẩu trang `/admin`. Để trống thì trang này bị tắt |
| `COOKIE_SECURE` | `false` | Đặt `true` khi người chơi vào bằng HTTPS |
| `ALLOW_BOTS` | `true` | Cho phép thêm bot |
| `TIME_SCALE` | `1` | Nhân mọi mốc thời gian trong ván |

### Chơi trong mạng LAN

Người khác mở `http://<IP máy bạn>:3000`. Nếu không vào được, hãy cho phép cổng 3000 qua tường lửa. Khi Docker chạy trong WSL2 mà không dùng Docker Desktop, Windows có thể cần thêm `netsh interface portproxy` để chuyển cổng.

### Đặt sau reverse proxy

Proxy phải chuyển tiếp WebSocket và giữ nguyên header `Host`, vì server đối chiếu `Origin` với `Host`. Dùng HTTPS thì đặt `COOKIE_SECURE=true`.

### Sao lưu

Hồ sơ, bảng xếp hạng và lịch sử ván nằm trong volume `masoi-data`.

```sh
docker compose stop
docker compose cp masoi:/data ./backup
docker compose start
```

Khôi phục (ghi đè dữ liệu hiện có):

```sh
docker compose stop
docker compose run --rm -T --user root -v "$PWD/backup:/backup:ro" masoi sh -c 'rm -f /data/* && cp /backup/* /data/ && chown -R node:node /data'
docker compose start
```

`docker compose down` giữ dữ liệu, còn `docker compose down -v` xóa hết.

## Phát triển

Cần Node 22.18 trở lên (server chạy thẳng TypeScript).

```sh
npm install
npm run dev:server   # cổng 3000
npm run dev:web      # cổng 5173, tự chuyển tiếp /api và /socket.io
npm run check        # kiểm tra kiểu
npm test             # luật, ván ngẫu nhiên, HTTP và socket
```

| Thư mục | Nội dung |
| --- | --- |
| `shared/` | Vai trò và kiểu dữ liệu dùng chung |
| `server/game.ts` | Toàn bộ luật chơi, không phụ thuộc mạng |
| `server/rooms.ts` | Phòng, đồng hồ, bot, chat, kết nối lại |
| `server/app.ts` | HTTP API, phiên đăng nhập, trang tĩnh |
| `server/db.ts` | SQLite |
| `src/` | Giao diện |

Hai nguyên tắc khi sửa luật:

- `Game.options(id)` là nơi duy nhất quyết định một người được làm gì. Giao diện, bot và bước kiểm tra trên server đều dùng nó.
- `Game.viewFor(id)` là nơi duy nhất tạo dữ liệu gửi cho một người. Đừng gửi trạng thái ván bằng đường khác, nếu không vai trò có thể bị lộ.

Luật chi tiết nằm trong [RULES.md](RULES.md).

## Giới hạn

- Ván đang chơi nằm trong RAM. Khởi động lại server thì mất các phòng và ván đang mở.
- Tài khoản gắn với cookie của trình duyệt. Xóa cookie là mất tài khoản và không khôi phục được.
- Chỉ chạy được một bản server cho mỗi cơ sở dữ liệu.
- Bot đi ngẫu nhiên trong các nước hợp lệ. Ván có bot không tính vào bảng xếp hạng.

## Khác với trang gốc

- Vào chơi bằng tên, không có đăng nhập Google.
- Luật được viết lại từ những gì client gốc để lộ. Phần server gốc không xem được nên có thể khác ở các tình huống hiếm.
- Không dùng ảnh hay lời mô tả của trang gốc. Vai trò được minh họa bằng emoji.
- Các trang quản trị gộp thành một trang `/admin`.
- Có bot do server điều khiển.
