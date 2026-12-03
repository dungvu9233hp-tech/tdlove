// Thú cưng chung (phase32.sql): tâm trạng hiện ra từ độ no và độ vui
export function petMood(full: number, joy: number) {
  if (full < 20) return { e: '😵', t: 'Đói meo rồi…', hungry: true }
  if (full < 45) return { e: '🥺', t: 'Hơi đói bụng', hungry: true }
  if (joy < 30) return { e: '😔', t: 'Buồn, muốn được chơi', hungry: false }
  if (full > 80 && joy > 80) return { e: '🥰', t: 'Hạnh phúc tột độ', hungry: false }
  return { e: '😊', t: 'Đang vui vẻ', hungry: false }
}
