import { ROLES, type Role } from '$shared/roles';
import type { Action, Phase, Winner } from '$shared/types';

export const PHASE_TEXT: Record<Phase, { title: string; hint: string }> = {
	ROLE_ASSIGN: { title: 'Chia bài', hint: 'Xem kỹ vai trò của bạn rồi bấm Sẵn sàng.' },
	NIGHT_SLEEP: { title: 'Làng đang ngủ', hint: 'Hãy chờ đến lượt bạn hoặc chờ trời sáng.' },
	NIGHT_THIEF: { title: 'Kẻ Cắp', hint: 'Chọn một trong hai lá bài. Bạn sẽ chơi với lá đó đến hết ván.' },
	NIGHT_CUPID: { title: 'Thần Tình Yêu', hint: 'Chọn hai người để ghép đôi. Bạn có thể chọn chính mình.' },
	NIGHT_WILD_GIRL: { title: 'Cô Gái Hoang Dã', hint: 'Chọn thần tượng. Nếu họ chết, bạn hóa Sói.' },
	NIGHT_BODYGUARD: { title: 'Vệ Sĩ', hint: 'Chọn người bạn sẽ bảo vệ đến hết ván.' },
	NIGHT_DEMON_LORD: { title: 'Quỷ Dữ', hint: 'Chọn người bị khóa kỹ năng đêm nay.' },
	NIGHT_WOLF_WITCH: { title: 'Phù Thủy Sói', hint: 'Phép chỉ dùng được một lần mỗi ván.' },
	NIGHT_SILENCER: { title: 'Kẻ Bịt Miệng', hint: 'Chọn người không được nói vào ngày mai.' },
	NIGHT_VOTE_DISRUPTOR: { title: 'Kẻ Phá Rối Phiếu', hint: 'Chọn người có phiếu không được tính vào ngày mai.' },
	NIGHT_WHITEWASHER: { title: 'Kẻ Tẩy Trắng', hint: 'Chọn người sẽ hiện là Dân Làng khi chết. Chỉ dùng một lần mỗi ván.' },
	NIGHT_GUARD: { title: 'Bảo Vệ', hint: 'Chọn người để bảo vệ đêm nay.' },
	NIGHT_DOCTOR: { title: 'Bác Sĩ', hint: 'Chọn người để bảo vệ đêm nay.' },
	NIGHT_GHOST: { title: 'Vong Hồn', hint: 'Chọn người sống để phù hộ đêm nay.' },
	NIGHT_WANDERER: { title: 'Bé Đào', hint: 'Chọn nhà để ngủ nhờ đêm nay.' },
	NIGHT_SEER: { title: 'Tiên Tri', hint: 'Chọn một người để soi phe.' },
	NIGHT_FORTUNETELLER: { title: 'Thầy Bói', hint: 'Chọn hai người để so phe.' },
	NIGHT_DETECTIVE: { title: 'Thám Tử', hint: 'Chọn một người để biết họ có chức năng hay không.' },
	NIGHT_PIED_PIPER: { title: 'Kẻ Thổi Sáo', hint: 'Chọn một hoặc hai người để mê hoặc.' },
	NIGHT_GRIM_REAPER: { title: 'Thần Chết', hint: 'Đánh dấu người bạn đoán sắp chết.' },
	NIGHT_DEMON: { title: 'Yêu Tinh', hint: 'Đầu độc một người. Nọc phát tác vào cuối đêm sau.' },
	NIGHT_SHADOW: { title: 'Ma Sói Tàng Hình', hint: 'Chọn con mồi riêng của bạn.' },
	NIGHT_WOLF: { title: 'Bầy Sói thức giấc', hint: 'Quá nửa bầy cùng chọn một người thì chốt ngay.' },
	NIGHT_WHITE_WOLF: { title: 'Ma Sói Trắng', hint: 'Bạn có thể cắn một đồng đội Sói.' },
	NIGHT_WITCH: { title: 'Nữ Phù Thủy', hint: 'Mỗi đêm dùng tối đa một bình.' },
	DAY_REVEAL: { title: 'Bình minh', hint: 'Cả làng kiểm tra xem ai còn sống.' },
	DAY_HUNTER_SHOT: { title: 'Phát súng cuối cùng', hint: 'Người vừa chết được bắn một phát trước khi đi.' },
	DAY_SHERIFF_TRANSFER: { title: 'Trao huy hiệu', hint: 'Cảnh Sát Trưởng đang chọn người kế nhiệm.' },
	DAY_SHERIFF_ELECTION: { title: 'Bầu Cảnh Sát Trưởng', hint: 'Người được bầu có phiếu tính gấp đôi.' },
	DAY_CORONER: { title: 'Khám nghiệm', hint: 'Bác Sĩ Pháp Y đang xem xét các nạn nhân.' },
	DAY_DISCUSSION: { title: 'Thảo luận', hint: 'Trao đổi với cả làng để tìm ra Ma Sói.' },
	DAY_VOTE: { title: 'Bỏ phiếu treo cổ', hint: 'Phiếu đã gửi thì không đổi được.' },
	DAY_RESULT: { title: 'Kết quả bỏ phiếu', hint: 'Đêm sắp xuống.' },
	GAME_OVER: { title: 'Kết thúc', hint: '' }
};

export const ACTION_TEXT: Record<Action, string> = {
	'role:confirm': 'Sẵn sàng', 'thief:steal': 'Lấy lá này', 'cupid:link': 'Ghép đôi', 'wild-girl:idol': 'Chọn làm thần tượng',
	'bodyguard:protect': 'Bảo vệ cả ván', 'demon-lord:curse': 'Nguyền rủa', 'demon-lord:skip': 'Bỏ qua', 'wolf-witch:shield': 'Tạo khiên',
	'wolf-witch:silence': 'Khóa kỹ năng', 'wolf-witch:skip': 'Bỏ qua', 'silencer:silence': 'Bịt miệng', 'vote-disruptor:disrupt': 'Phá phiếu',
	'whitewasher:wash': 'Tẩy trắng', 'whitewasher:skip': 'Để dành', 'guard:protect': 'Bảo vệ', 'doctor:protect': 'Bảo vệ',
	'ghost:protect': 'Phù hộ', 'ghost:skip': 'Để dành', 'wanderer:visit': 'Ngủ nhờ', 'seer:inspect': 'Soi', 'fortune:compare': 'So phe',
	'detective:investigate': 'Điều tra', 'pied-piper:enchant': 'Mê hoặc', 'grim-reaper:reap': 'Đánh dấu', 'grim-reaper:skip': 'Bỏ qua',
	'demon:poison': 'Đầu độc', 'demon:skip': 'Bỏ qua', 'shadow-wolf:kill': 'Cắn', 'shadow-wolf:skip': 'Bỏ qua', 'wolf:vote': 'Bỏ phiếu cắn',
	'wolf:trap-peeker': 'Đặt bẫy bắt Cô Bé', 'little-girl:peek': 'Rình', 'little-girl:skip': 'Ngủ tiếp', 'white-wolf:kill': 'Cắn đồng đội',
	'white-wolf:skip': 'Bỏ qua', 'witch:heal': 'Dùng bình cứu', 'witch:kill': 'Dùng bình độc', 'witch:skip': 'Không dùng', 'hunter:shoot': 'Bắn',
	'sheriff:vote': 'Bầu', 'sheriff:transfer': 'Trao huy hiệu', 'coroner:investigate': 'Khám nghiệm', 'coroner:skip': 'Bỏ qua',
	'blacksmith:armor': 'Mặc giáp', 'actor:perform': 'Vào vai Thợ Rèn', 'day:timer-skip': 'Kết thúc thảo luận sớm', vote: 'Bỏ phiếu treo', 'vote:skip': 'Phiếu trắng'
};

export function winnerText(winner: Winner): string {
	switch (winner) {
		case 'VILLAGE':
			return 'Phe Dân Làng thắng';
		case 'WEREWOLF':
			return 'Phe Ma Sói thắng';
		case 'LOVERS':
			return 'Cặp tình nhân thắng';
		case 'NO_WINNER':
			return 'Không ai thắng';
		default:
			return `${ROLES[winner as Role].name} thắng`;
	}
}
