export type Team = 'WEREWOLF' | 'VILLAGE' | 'NEUTRAL';
export type Complexity = 'basic' | 'intermediate' | 'advanced';

export interface RoleMeta {
	name: string;
	team: Team;
	icon: string;
	complexity: Complexity;
	/** Dương nghiêng về Dân, âm nghiêng về Sói. */
	weight: number;
	summary: string;
	description: string;
	win?: string;
}

const role = (
	name: string,
	team: Team,
	icon: string,
	complexity: Complexity,
	weight: number,
	summary: string,
	description: string,
	win?: string
): RoleMeta => ({ name, team, icon, complexity, weight, summary, description, win });

export const ROLES = {
	WEREWOLF: role('Ma Sói', 'WEREWOLF', '🐺', 'basic', -6, 'Cùng bầy chọn con mồi mỗi đêm.', 'Bầy bỏ phiếu cắn và có thể đổi phiếu. Khi quá nửa số phiếu cùng chọn một người, bầy chốt ngay. Hết giờ mà chưa đủ phiếu thì đêm đó không cắn.'),
	WHITE_WEREWOLF: role('Ma Sói Trắng', 'WEREWOLF', '🤍', 'advanced', -9, 'Sói phản bội, muốn thắng một mình.', 'Cắn cùng bầy. Vào đêm chẵn, bạn được cắn riêng một đồng đội Sói hoặc bỏ qua.', 'Thắng riêng khi là Sói cuối cùng và chỉ còn tối đa một người ngoài phe Sói.'),
	ALPHA_WEREWOLF: role('Ma Sói Đầu Đàn', 'WEREWOLF', '👑', 'intermediate', -8, 'Tiên Tri soi ra Dân Làng.', 'Cắn cùng bầy. Tiên Tri soi bạn sẽ thấy phe Dân, nhưng Thám Tử vẫn biết bạn có chức năng.'),
	TOUGH_WEREWOLF: role('Ma Sói Hai Mạng', 'WEREWOLF', '💪', 'intermediate', -8, 'Sống sót qua đòn chí mạng đầu tiên.', 'Cắn cùng bầy. Bạn chịu được một đòn từ Sói Trắng, Phù Thủy hoặc Yêu Tinh. Treo cổ và đạn của Thợ Săn vẫn hạ bạn ngay.'),
	WOLF_CUB: role('Ma Sói Bé', 'WEREWOLF', '🐾', 'advanced', -5, 'Cái chết của bạn khiến bầy nổi giận.', 'Bạn biết bầy Sói nhưng không bỏ phiếu cắn. Nếu bạn chết mà không phải do treo cổ, đêm sau bầy có thêm một lượt cắn.', 'Nếu bạn bị treo cổ, phe Sói thắng.'),
	WOLF_WITCH: role('Phù Thủy Sói', 'WEREWOLF', '🧿', 'advanced', -7, 'Một phép duy nhất: khiên hoặc khóa.', 'Cắn cùng bầy. Một lần mỗi ván, bạn tạo khiên cho một Sói (chặn Sói Trắng, thuốc độc và phiên treo cổ hôm sau) hoặc khóa kỹ năng đêm nay của một người.'),
	OLD_WOLF: role('Sói Già', 'WEREWOLF', '🧓', 'advanced', -5, 'Con sói lạc bầy.', 'Bạn không biết bầy và bầy không biết bạn. Khi bạn chết, đêm sau lá phiếu cắn đầu tiên của bầy không được tính. Nếu bạn bị treo cổ, một người đã bỏ phiếu cho bạn bị khóa kỹ năng đêm sau.'),
	CRAZY_WEREWOLF: role('Ma Sói Điên', 'WEREWOLF', '🌀', 'advanced', -6, 'Là Sói mà không hề biết.', 'Bạn chỉ thấy mình là Dân Làng. Bầy cũng không biết bạn. Tiên Tri soi ra phe Sói và bạn thắng cùng phe Sói.'),
	SHADOW_WEREWOLF: role('Ma Sói Tàng Hình', 'WEREWOLF', '🌫️', 'advanced', -8, 'Đi săn một mình trong bóng tối.', 'Mỗi đêm bạn cắn riêng một người hoặc bỏ qua. Đòn cắn vô hại với phe Sói. Bầy không biết bạn và Tiên Tri soi bạn ra phe Dân.'),
	SPY_WEREWOLF: role('Ma Sói Gián Điệp', 'WEREWOLF', '🕶️', 'advanced', -7, 'Biết Tiên Tri đã soi ai.', 'Cắn cùng bầy. Bạn được báo mục tiêu của mọi lượt soi. Tiên Tri soi bạn ra phe Dân.'),

	VILLAGER: role('Dân Làng', 'VILLAGE', '🧑‍🌾', 'basic', 1, 'Vũ khí là lời nói và lá phiếu.', 'Bạn không có kỹ năng. Hãy quan sát, suy luận và thuyết phục cả làng.'),
	SEER: role('Tiên Tri', 'VILLAGE', '🔮', 'basic', 7, 'Mỗi đêm soi phe của một người.', 'Chọn một người để biết họ thuộc phe Dân, Sói hay Trung Lập. Một số Sói giả dạng được phe Dân.'),
	APPRENTICE_SEER: role('Tiên Tri Tập Sự', 'VILLAGE', '🔭', 'intermediate', 4, 'Người kế nghiệp Tiên Tri.', 'Khi Tiên Tri chết, bạn soi thay từ đêm kế tiếp.'),
	HUNTER: role('Thợ Săn', 'VILLAGE', '🏹', 'basic', 3, 'Chết thì kéo theo một người.', 'Bạn không có lượt ban đêm. Khi chết vì bất cứ lý do gì, kể cả bị treo cổ, bạn chọn một người để bắn và người đó chắc chắn chết cùng. Nếu hết giờ, mục tiêu được chọn ngẫu nhiên.'),
	GUARD: role('Bảo Vệ', 'VILLAGE', '🛡️', 'basic', 3, 'Mỗi đêm che chở một người.', 'Chặn đòn cắn của bầy, của Sói Tàng Hình và nọc Yêu Tinh. Được tự bảo vệ, nhưng không chọn cùng một người hai đêm liền.'),
	FORTUNETELLER: role('Thầy Bói', 'VILLAGE', '🃏', 'intermediate', 5, 'So phe của hai người.', 'Mỗi đêm chọn hai người khác để biết họ cùng phe hay khác phe.'),
	WITCH: role('Nữ Phù Thủy', 'VILLAGE', '🧪', 'intermediate', 4, 'Một bình cứu, một bình độc.', 'Mỗi bình dùng một lần và mỗi đêm chỉ dùng một bình. Bình cứu dành cho nạn nhân của lượt cắn đầu tiên, kể cả chính bạn.'),
	WHITEWASHER: role('Kẻ Tẩy Trắng', 'VILLAGE', '🧹', 'advanced', 2, 'Che lá bài của người đã khuất.', 'Một lần mỗi ván, chọn một người. Khi họ chết, người khác chỉ thấy lá Dân Làng cho đến hết ván.'),
	DOCTOR: role('Bác Sĩ', 'VILLAGE', '⚕️', 'intermediate', 3, 'Trực cấp cứu mỗi đêm.', 'Bảo vệ một người giống như Bảo Vệ. Không chọn cùng một người hai đêm liền.'),
	DETECTIVE: role('Thám Tử', 'VILLAGE', '🔍', 'intermediate', 4, 'Phát hiện người có chức năng.', 'Mỗi đêm chọn một người để biết lá bài của họ có khác Dân Làng thường hay không.'),
	CORONER: role('Bác Sĩ Pháp Y', 'VILLAGE', '🔬', 'intermediate', 2, 'Tìm phe gây ra cái chết.', 'Sáng sau đêm có người chết, chọn một nạn nhân để biết phe đã ra tay, nếu xác định được.'),
	SILENCER: role('Kẻ Bịt Miệng', 'VILLAGE', '🤐', 'intermediate', 2, 'Bắt một người im lặng.', 'Mỗi đêm chọn một người. Hôm sau họ không được nói trong phiên thảo luận nhưng vẫn được bỏ phiếu.'),
	VOTE_DISRUPTOR: role('Kẻ Phá Rối Phiếu', 'VILLAGE', '🚫', 'intermediate', 2, 'Vô hiệu một lá phiếu.', 'Mỗi đêm chọn một người, kể cả chính mình. Phiếu treo cổ hôm sau của họ không có giá trị.'),
	SHERIFF: role('Cảnh Sát Trưởng', 'VILLAGE', '⭐', 'basic', 2, 'Chức danh do làng bầu.', 'Đây là huy hiệu, không phải lá bài. Phiếu của người giữ huy hiệu tính gấp đôi và phá thế hòa. Khi chết, họ trao huy hiệu cho người khác.'),
	LITTLE_GIRL: role('Cô Bé', 'VILLAGE', '👧', 'intermediate', 4, 'Rình bầy Sói qua khe cửa.', 'Khi bầy Sói thức, bạn có thể rình để biết tối đa hai Sói trong bầy. Bầy có một chiếc bẫy cho cả ván: ai rình trúng đêm có bẫy sẽ chết, và bầy bỏ lượt cắn.'),
	BLACKSMITH: role('Thợ Rèn', 'VILLAGE', '⚒️', 'intermediate', 3, 'Rèn một bộ giáp cho chính mình.', 'Khi thảo luận, bạn mặc giáp một lần mỗi ván. Giáp chặn một đòn ban đêm hoặc một lần treo cổ.'),
	ACTOR: role('Diễn Viên', 'VILLAGE', '🎭', 'advanced', 3, 'Vào vai Thợ Rèn đã khuất.', 'Khi thảo luận, bạn chọn một Thợ Rèn đã chết để mượn kỹ năng giáp, dùng một lần mỗi ván.'),
	INNOCENT: role('Lãng Khách', 'VILLAGE', '🕊️', 'intermediate', 2, 'Bị treo oan thì phe Dân thắng.', 'Bạn không có kỹ năng chủ động.', 'Nếu bạn bị biểu quyết treo cổ, bạn sống sót và phe Dân thắng ngay.'),
	ELDER: role('Già Làng', 'VILLAGE', '👴', 'advanced', 5, 'Hai mạng, nhưng đừng treo nhầm.', 'Bạn chịu được đòn đầu tiên từ bầy Sói, Sói Tàng Hình, Phù Thủy hoặc Yêu Tinh, nhưng không chịu được đạn của Thợ Săn. Nếu bạn bị treo cổ, phe Dân mất các kỹ năng chủ động.'),
	BODYGUARD: role('Vệ Sĩ', 'VILLAGE', '🪖', 'intermediate', 3, 'Chết thay cho người mình bảo vệ.', 'Đêm đầu, chọn một người để bảo vệ cả ván. Đòn chí mạng ban đêm nhắm vào họ sẽ giết bạn thay. Nếu họ bị treo cổ, bạn chết theo.'),
	WANDERER: role('Bé Đào', 'VILLAGE', '🏠', 'intermediate', 1, 'Mỗi đêm ngủ nhờ một nhà.', 'Khi vắng nhà, bạn tránh được đòn cắn và thuốc độc. Bạn chết nếu chủ nhà là Sói hoặc chết trong đêm. Không ngủ nhờ cùng một nhà hai đêm liền.'),
	WILD_GIRL: role('Cô Gái Hoang Dã', 'VILLAGE', '🌿', 'advanced', -1, 'Thần tượng chết thì hóa Sói.', 'Đêm đầu, chọn một thần tượng. Nếu họ chết, bạn gia nhập bầy Sói khi đêm tiếp theo bắt đầu.'),

	THIEF: role('Kẻ Cắp', 'NEUTRAL', '🎴', 'advanced', 1, 'Chọn lại số phận trước đêm đầu.', 'Mỗi Kẻ Cắp cần thêm hai lá bài dư. Bạn chọn một trong hai lá và chơi với lá đó đến hết ván.', 'Theo lá bài đã chọn.'),
	TRAITOR: role('Kẻ Phản Bội', 'NEUTRAL', '🗡️', 'advanced', -1, 'Không thuộc về ai.', 'Bạn không có kỹ năng và không có đồng minh.', 'Thắng riêng khi là người duy nhất còn sống.'),
	FOOL: role('Kẻ Khờ', 'NEUTRAL', '🤡', 'basic', 0, 'Thoát án treo lần đầu.', 'Lần đầu bị treo cổ, bạn sống sót nhưng mất quyền bỏ phiếu. Lần thứ hai bạn sẽ chết.', 'Thắng cùng phe Dân hoặc phe Sói nếu bạn còn sống.'),
	DEMON: role('Yêu Tinh', 'NEUTRAL', '🐍', 'intermediate', -4, 'Nọc độc phát tác chậm một đêm.', 'Mỗi đêm đầu độc một người. Họ chết vào cuối đêm sau nếu bạn còn sống và họ không được bảo vệ.', 'Thắng riêng khi là người duy nhất còn sống. Thắng cùng nếu còn sống khi Sói Bé hoặc Lãng Khách bị treo cổ.'),
	CUPID: role('Thần Tình Yêu', 'NEUTRAL', '💘', 'advanced', -1, 'Buộc hai số phận vào nhau.', 'Đêm đầu, ghép đôi hai người, có thể gồm chính bạn. Một người chết thì người kia chết theo.', 'Thắng cùng phe Dân. Hai người yêu khác phe thắng riêng nếu là hai người cuối cùng.'),
	LONE_HUNTER: role('Thợ Săn Độc', 'NEUTRAL', '🪓', 'intermediate', 0, 'Sống dai hơn người khác một mạng.', 'Bạn thoát chết ở đòn chí mạng hoặc án treo đầu tiên, trừ đạn của Thợ Săn.', 'Thắng riêng khi là người cuối cùng, hoặc thắng cùng phe Dân hay phe Sói nếu còn sống.'),
	IDIOT: role('Kẻ Ăn Hại', 'NEUTRAL', '🥴', 'intermediate', 0, 'Làng không nỡ treo cổ bạn.', 'Bạn luôn sống sót khi bị treo cổ, nhưng mất quyền bỏ phiếu từ lần đầu.', 'Thắng cùng phe Dân hoặc phe Sói nếu bạn còn sống.'),
	DEMON_LORD: role('Quỷ Dữ', 'NEUTRAL', '😈', 'advanced', -5, 'Khóa kỹ năng của một người mỗi đêm.', 'Người bị nguyền không dùng được kỹ năng trong đêm đó.', 'Thắng riêng khi là người duy nhất còn sống.'),
	AVENGER: role('Kẻ Báo Thù', 'NEUTRAL', '💣', 'intermediate', -2, 'Treo tôi thì không ai thắng.', 'Bạn không có kỹ năng chủ động. Nếu bạn bị treo cổ và chết, ván kết thúc không có người thắng.', 'Không có. Mục tiêu của bạn là kéo tất cả cùng thua.'),
	PIED_PIPER: role('Kẻ Thổi Sáo', 'NEUTRAL', '🎶', 'advanced', -4, 'Thôi miên cả làng.', 'Mỗi đêm mê hoặc một hoặc hai người. Người bị mê hoặc không thể bỏ phiếu treo bạn.', 'Thắng riêng khi mọi người còn sống khác đều bị mê hoặc.'),
	GRIM_REAPER: role('Thần Chết', 'NEUTRAL', '💀', 'advanced', -2, 'Đoán trước ai sắp chết.', 'Mỗi đêm đánh dấu một người. Nếu họ chết trong vòng này hoặc vòng sau, bạn được một điểm.', 'Thắng khi đủ 3 điểm và còn sống, hoặc là người duy nhất còn sống.'),
	JESTER: role('Kẻ Chán Đời', 'NEUTRAL', '🥀', 'basic', -1, 'Chỉ mong bị treo cổ.', 'Bạn không có kỹ năng. Hãy khiến cả làng nghi ngờ mình.', 'Thắng riêng ngay khi làng biểu quyết treo bạn.'),
	GHOST: role('Vong Hồn', 'NEUTRAL', '👻', 'advanced', 0, 'Chết rồi mới bắt đầu làm việc.', 'Sau khi chết, bạn có ba lượt bảo vệ người sống khỏi đòn cắn, bình độc và nọc Yêu Tinh.', 'Thắng cùng phe Dân, kể cả khi đã chết.')
} satisfies Record<string, RoleMeta>;

export type Role = keyof typeof ROLES;
export type RoleConfig = Partial<Record<Role, number>>;

export const ALL_ROLES = Object.keys(ROLES) as Role[];
/** Cảnh Sát Trưởng là chức danh nên không nằm trong bộ bài. */
export const DECK_ROLES = ALL_ROLES.filter((r) => r !== 'SHERIFF');
/** Các vai tham gia bầy: biết nhau, cùng bỏ phiếu cắn và có kênh chat Sói. */
export const PACK_ROLES: Role[] = ['WEREWOLF', 'WHITE_WEREWOLF', 'ALPHA_WEREWOLF', 'TOUGH_WEREWOLF', 'SPY_WEREWOLF', 'WOLF_WITCH'];
/** Vai Sói mà Tiên Tri soi ra phe Dân. */
export const DISGUISED_ROLES: Role[] = ['ALPHA_WEREWOLF', 'SHADOW_WEREWOLF', 'SPY_WEREWOLF'];

export const TEAM_NAME: Record<Team, string> = { WEREWOLF: 'Phe Ma Sói', VILLAGE: 'Phe Dân Làng', NEUTRAL: 'Phe Trung Lập' };

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 20;

export const countRoles = (config: RoleConfig) => Object.values(config).reduce((a, b) => a + (b ?? 0), 0);
/** Mỗi Kẻ Cắp cần hai lá dư, nên số người ít hơn số lá bài. */
export const playersNeeded = (config: RoleConfig) => countRoles(config) - 2 * (config.THIEF ?? 0);
export const balanceOf = (config: RoleConfig) =>
	Object.entries(config).reduce((sum, [r, n]) => sum + ROLES[r as Role].weight * (n ?? 0), 0);

/** Trả về thông báo lỗi, hoặc null nếu bộ bài hợp lệ. */
export function validateRoleConfig(config: RoleConfig): string | null {
	const need = playersNeeded(config);
	if (need < MIN_PLAYERS || need > MAX_PLAYERS) return `Bộ bài phải dành cho ${MIN_PLAYERS} đến ${MAX_PLAYERS} người chơi.`;
	const deck = Object.entries(config).flatMap(([r, n]) => Array<Role>(n ?? 0).fill(r as Role));
	if (!deck.some((r) => PACK_ROLES.includes(r) || r === 'SHADOW_WEREWOLF')) return 'Cần ít nhất một Sói biết đi săn.';
	if (deck.every((r) => ROLES[r].team === 'WEREWOLF')) return 'Cần ít nhất một người ngoài phe Sói.';
	return null;
}
