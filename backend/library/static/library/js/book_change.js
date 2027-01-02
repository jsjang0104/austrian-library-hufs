'use strict';

{
    const fallback = document.getElementById('call-number-confirmation');
    const confirmation = fallback.querySelector('input');
    const form = confirmation.form;
    const number = form.elements.namedItem('call_number');
    fallback.hidden = true;

    form.addEventListener('submit', (event) => {
        confirmation.checked = false;
        const next = number.value.trim();
        if (!next || next === confirmation.value) {
            return;
        }

        confirmation.checked = window.confirm(
            `기존 도서 ‘${confirmation.dataset.bookTitle}’의 청구기호를 변경하시겠습니까?\n\n` +
            `${confirmation.value} → ${next}\n\n` +
            '확인을 누르면 기존 도서 정보가 덮어써집니다.\n' +
            '새 책을 등록하려면 취소한 뒤 ‘도서 목록’에서 ‘추가’를 누르세요.'
        );
        if (!confirmation.checked) {
            event.preventDefault();
            number.focus();
        }
    });
}
