
const menuItems = [
    { id: 1, name: "카페라떼", price: 1200 },
    { id: 2, name: "연유라떼", price: 1200 },
    { id: 3, name: "복숭아 아이스티", price: 800 },
    { id: 4, name: "메론소다", price: 1000 },
    { id: 5, name: "뻥튀기 바닐라 아이스크림", price: 800 },
    { id: 6, name: "뻥튀기 초코 아이스크림", price: 1000 }
];

// 계좌 정보
const BANK_INFO = {
    bank: "은행명 입력 예정",
    account: "계좌번호 입력 예정",
    owner: "예금주 입력 예정"
};

let cart = [];
let resetTimer = null;
let isSubmitting = false;

const cafeDB = window.supabaseClient;


// =================================
// 주문 경로 확인 및 QR 유효성 검사
// =================================

const params = new URLSearchParams(window.location.search);
const source = params.get("source");

let orderSource = "kiosk";
let tableNumber = null;

if (source === "qr") {
    const tableValue = params.get("table");
    const table = Number(tableValue);

    if (
        tableValue === null ||
        tableValue.trim() === "" ||
        !Number.isInteger(table) ||
        table < 1 ||
        table > 5
    ) {
        alert("유효하지 않은 테이블입니다. 직원에게 문의해 주세요.");

        document.body.innerHTML = `
            <main style="text-align:center; padding:80px 20px;">
                <h2>잘못된 QR코드입니다.</h2>
                <p>직원에게 문의해 주세요.</p>
            </main>
        `;

        throw new Error("유효하지 않은 테이블 QR 접속");
    }

    orderSource = "qr";
    tableNumber = table;
}


// =================================
// QR 테이블 번호 표시
// =================================

const tableDisplay = document.getElementById("table-display");
const tableNumberDisplay = document.getElementById("table-number");

if (tableDisplay) {
    tableDisplay.hidden = true;
}

if (orderSource === "qr" && tableDisplay && tableNumberDisplay) {
    tableNumberDisplay.textContent = `${tableNumber}번 테이블`;
    tableDisplay.hidden = false;
}


// =================================
// 화면 전환
// =================================

function showPage(pageId) {
    [
        "menu-page",
        "cart-page",
        "checkout-page",
        "payment-page",
        "complete-page"
    ].forEach(id => {
        document.getElementById(id).hidden = id !== pageId;
    });
}


// =================================
// 총금액 계산
// =================================

function getTotal() {
    return cart.reduce(
        (sum, item) => sum + item.price * item.quantity,
        0
    );
}


// =================================
// 메뉴 담기
// =================================

document.querySelectorAll(".menu-card button").forEach(button => {
    button.addEventListener("click", () => {
        const id = Number(button.dataset.id);
        const selected = menuItems.find(item => item.id === id);

        if (!selected) return;

        const existing = cart.find(item => item.id === id);

        if (existing) {
            existing.quantity++;
        } else {
            cart.push({ ...selected, quantity: 1 });
        }

        updateCart();

        button.textContent = "담았습니다!";

        setTimeout(() => {
            button.textContent = "메뉴 선택";
        }, 700);
    });
});


// =================================
// 장바구니 열기
// =================================

document.getElementById("cart-button").addEventListener("click", () => {
    showPage("cart-page");
});


// 메뉴로 돌아가기
document.getElementById("back-button").addEventListener("click", () => {
    showPage("menu-page");
});


// =================================
// 장바구니 수량 변경 및 삭제
// =================================

document.getElementById("cart-list").addEventListener("click", event => {
    const button = event.target.closest("button");

    if (!button) return;

    const id = Number(button.dataset.id);
    const item = cart.find(item => item.id === id);

    if (!item) return;

    if (button.classList.contains("plus")) {
        item.quantity++;
    }

    if (button.classList.contains("minus")) {
        item.quantity--;

        if (item.quantity <= 0) {
            cart = cart.filter(item => item.id !== id);
        }
    }

    if (button.classList.contains("remove")) {
        cart = cart.filter(item => item.id !== id);
    }

    updateCart();
});


// =================================
// 장바구니 업데이트
// =================================

function updateCart() {
    const cartList = document.getElementById("cart-list");
    const totalPrice = document.getElementById("total-price");
    const cartCount = document.getElementById("cart-count");

    cartList.innerHTML = "";

    let count = 0;

    if (cart.length === 0) {
        cartList.innerHTML =
            '<p class="empty-cart">아직 선택한 메뉴가 없습니다.</p>';
    }

    cart.forEach(item => {
        const itemTotal = item.price * item.quantity;
        count += item.quantity;

        const div = document.createElement("div");
        div.className = "cart-item";

        div.innerHTML = `
            <div class="cart-item-info">
                <strong>${item.name}</strong>
                <span>${itemTotal.toLocaleString()}원</span>
            </div>

            <div class="quantity-controls">
                <button class="minus" data-id="${item.id}">−</button>
                <span>${item.quantity}</span>
                <button class="plus" data-id="${item.id}">+</button>
                <button class="remove" data-id="${item.id}">🗑️</button>
            </div>
        `;

        cartList.appendChild(div);
    });

    totalPrice.textContent = getTotal().toLocaleString();
    cartCount.textContent = count;
}


// =================================
// 주문자 정보 화면 열기
// =================================

document.getElementById("checkout-button").addEventListener("click", () => {
    if (cart.length === 0) {
        alert("장바구니가 비어 있습니다!");
        return;
    }

    const routeText = orderSource === "kiosk"
        ? "키오스크 주문 · 앞 창구 수령"
        : `QR 주문 · 테이블 ${tableNumber}번 · 직원 서빙`;

    document.getElementById("order-route").textContent = routeText;

    document.getElementById("checkout-total").textContent =
        getTotal().toLocaleString();

    showPage("checkout-page");
});


// =================================
// 주문자 정보에서 결제 화면으로 이동
// =================================

document.getElementById("order-form").addEventListener("submit", event => {
    event.preventDefault();

    if (cart.length === 0) return;

    updatePaymentSummary();
    showPage("payment-page");
});


// =================================
// 결제 화면 주문 내역 및 금액 표시
// =================================

function updatePaymentSummary() {
    const list = document.getElementById("payment-order-list");

    list.innerHTML = "";

    cart.forEach(item => {
        const div = document.createElement("div");
        div.className = "cart-item";

        div.innerHTML = `
            <div class="cart-item-info">
                <strong>${item.name} × ${item.quantity}</strong>
                <span>${(item.price * item.quantity).toLocaleString()}원</span>
            </div>
        `;

        list.appendChild(div);
    });

    const total = getTotal();

    document.getElementById("payment-total").textContent =
        total.toLocaleString();

    document.getElementById("cash-amount").textContent =
        total.toLocaleString() + "원";

    document.getElementById("transfer-amount").textContent =
        total.toLocaleString();

    document.getElementById("bank-name").textContent = BANK_INFO.bank;

    document.getElementById("bank-account").textContent =
        BANK_INFO.account;

    document.getElementById("bank-owner").textContent = BANK_INFO.owner;
}


// =================================
// 결제 방법 선택
// =================================

document.querySelectorAll('input[name="payment-method"]').forEach(radio => {
    radio.addEventListener("change", () => {
        const method = document.querySelector(
            'input[name="payment-method"]:checked'
        ).value;

        document.getElementById("cash-info").hidden =
            method !== "cash";

        document.getElementById("transfer-info").hidden =
            method !== "transfer";
    });
});


// 결제 화면에서 주문자 정보로 돌아가기
document.getElementById("payment-back-button").addEventListener("click", () => {
    showPage("checkout-page");
});


// 주문자 정보에서 장바구니로 돌아가기
document.getElementById("checkout-back-button").addEventListener("click", () => {
    showPage("cart-page");
});


// =================================
// 최종 주문 접수
// =================================

document.getElementById("payment-submit-button").addEventListener(
    "click",
    async () => {
        if (cart.length === 0 || isSubmitting) return;

        const selectedPayment = document.querySelector(
            'input[name="payment-method"]:checked'
        );

        if (!selectedPayment) {
            alert("결제 방법을 선택해 주세요.");
            return;
        }

        if (!cafeDB) {
            alert("서버 연결에 실패했습니다. 페이지를 새로고침해 주세요.");
            return;
        }

        const name = document.getElementById("customer-name").value.trim();
        const phone = document.getElementById("customer-phone").value.trim();
        const smsConsent = document.getElementById("sms-consent").checked;
        const paymentMethod = selectedPayment.value;

        if (!name || !phone) {
            alert("주문자 정보를 확인해 주세요.");
            showPage("checkout-page");
            return;
        }

        const submitButton = document.getElementById(
            "payment-submit-button"
        );

        isSubmitting = true;
        submitButton.disabled = true;
        submitButton.textContent = "주문 접수 중...";

        clearTimeout(resetTimer);

        try {
            const total = getTotal();

            const pickup = orderSource === "kiosk"
                ? "앞 창구 수령"
                : "테이블 서빙";

            const { data: orderNumber, error } = await cafeDB.rpc(
                "submit_order",
                {
                    p_customer_name: name,
                    p_customer_phone: phone,
                    p_sms_consent: smsConsent,
                    p_items: cart.map(item => ({
                        id: item.id,
                        name: item.name,
                        price: item.price,
                        quantity: item.quantity
                    })),
                    p_total_price: total,
                    p_source: orderSource,
                    p_table_number: tableNumber,
                    p_pickup: pickup,
                    p_payment_method: paymentMethod
                }
            );

            if (error) throw error;

            const { data: waitingCount, error: waitingError } =
                await cafeDB.rpc("get_waiting_count", {
                    p_order_number: orderNumber
                });

            if (waitingError) {
                console.error("대기 건수 조회 오류:", waitingError);
            }

            document.getElementById("order-number").textContent =
                `${orderNumber}번`;

            const routeText = orderSource === "kiosk"
                ? "키오스크 주문 · 앞 창구 수령"
                : `QR 주문 · 테이블 ${tableNumber}번 · 직원 서빙`;

            document.getElementById("complete-route").textContent =
                routeText;

            const paymentText = paymentMethod === "cash"
                ? "현금 결제 · 카운터에서 결제해 주세요."
                : "계좌이체 선택 · 음료 수령 시 입금 확인을 진행합니다.";

            document.getElementById("complete-message").innerHTML = `
                <strong style="font-size:18px; color:#49372d;">
                    결제 금액 ${total.toLocaleString()}원
                </strong>
                <br><br>
                ${paymentText}
                <br><br>
                <strong style="font-size:20px; color:#49372d;">
                    앞에 대기 중인 주문 ${
                        waitingError ? "확인 불가" : waitingCount + "건"
                    }
                </strong>
                <br><br>
                ${
                    smsConsent
                        ? "음료 준비 완료 시 문자 안내를 받을 수 있습니다."
                        : "주문이 정상적으로 접수되었습니다."
                }
                <br><br>
                <span style="font-size:13px; color:#88796e;">
                    5초 후 처음 화면으로 돌아갑니다.
                </span>
            `;

            showPage("complete-page");

            resetTimer = setTimeout(() => {
                resetOrder();
            }, 5000);

        } catch (error) {
            console.error("주문 접수 오류:", error);

            alert(
                "주문 접수에 실패했습니다.\n" +
                (error.message || "잠시 후 다시 시도해 주세요.")
            );

        } finally {
            isSubmitting = false;
            submitButton.disabled = false;
            submitButton.textContent = "주문 접수하기";
        }
    }
);


// =================================
// 처음으로 돌아가기
// =================================

function resetOrder() {
    clearTimeout(resetTimer);

    cart = [];

    document.getElementById("order-form").reset();

    document.querySelectorAll('input[name="payment-method"]').forEach(radio => {
        radio.checked = false;
    });

    document.getElementById("cash-info").hidden = true;
    document.getElementById("transfer-info").hidden = true;

    updateCart();
    showPage("menu-page");
}


// 처음으로 버튼
document.getElementById("new-order-button").addEventListener("click", () => {
    resetOrder();
});


// =================================
// 최초 실행
// =================================

updateCart();
