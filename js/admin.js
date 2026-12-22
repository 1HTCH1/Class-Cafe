
const cafeDB = window.supabaseClient;

const loginSection = document.getElementById("admin-login");
const dashboardSection = document.getElementById("admin-dashboard");

const loginForm = document.getElementById("login-form");
const loginMessage = document.getElementById("login-message");
const loginButton = document.getElementById("login-button");

const orderList = document.getElementById("order-list");

const logoutButton = document.getElementById("logout-button");
const refreshButton = document.getElementById("refresh-button");

let orderChannel = null;
let refreshTimer = null;
let isLoading = false;


// 로그인 화면
function showLogin() {
    loginSection.hidden = false;
    dashboardSection.hidden = true;
}


// 관리자 화면
function showDashboard() {
    loginSection.hidden = true;
    dashboardSection.hidden = false;
}


// 숫자 표시
function formatNumber(value) {
    return Number(value || 0).toLocaleString("ko-KR");
}


// HTML 문자열 안전 처리
function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => {
        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };

        return entities[char];
    });
}


// 날짜 표시
function formatDate(value) {
    if (!value) return "-";

    return new Date(value).toLocaleString("ko-KR", {
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit"
    });
}


// 로그인
loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = document.getElementById("admin-email").value;
    const password = document.getElementById("admin-password").value;

    loginButton.disabled = true;
    loginMessage.textContent = "로그인 중...";

    const { error } = await cafeDB.auth.signInWithPassword({
        email,
        password
    });

    loginButton.disabled = false;

    if (error) {
        loginMessage.textContent = "로그인 실패: " + error.message;
        return;
    }

    loginMessage.textContent = "";

    showDashboard();

    await loadOrders();
    startRealtime();
});


// 로그아웃
logoutButton.addEventListener("click", async () => {
    stopRealtime();

    await cafeDB.auth.signOut();

    showLogin();
});


// 주문 현황 계산
function updateStatistics(orders) {
    const total = orders.length;

    const waiting = orders.filter(
        order => order.status === "received"
    ).length;

    const preparing = orders.filter(
        order => order.status === "preparing"
    ).length;

    const completed = orders.filter(
        order => order.status === "completed"
    ).length;

    document.getElementById("total-count").textContent =
        formatNumber(total);

    document.getElementById("waiting-count").textContent =
        formatNumber(waiting);

    document.getElementById("preparing-count").textContent =
        formatNumber(preparing);

    document.getElementById("completed-count").textContent =
        formatNumber(completed);
}


// 주문 불러오기
async function loadOrders() {
    if (isLoading) return;

    isLoading = true;

    const { data: orders, error } = await cafeDB
        .from("orders")
        .select("*")
        .order("created_at", { ascending: false });

    isLoading = false;

    if (error) {
        orderList.innerHTML = `
            <p class="empty-orders">
                주문을 불러오지 못했습니다.
                ${escapeHTML(error.message)}
            </p>
        `;
        return;
    }

    updateStatistics(orders || []);

    if (!orders || orders.length === 0) {
        orderList.innerHTML = `
            <div class="empty-orders">
                <div class="empty-icon">☕</div>
                <h3>아직 주문이 없습니다.</h3>
                <p>새로운 주문이 들어오면 여기에 표시됩니다.</p>
            </div>
        `;
        return;
    }

    orderList.innerHTML = "";

    orders.forEach((order) => {
        const card = document.createElement("div");
        card.className = "order-card";

        const items = Array.isArray(order.items)
            ? order.items
            : [];

        const menuHTML = items.map((item) => `
            <div class="order-menu-item">
                <span>${escapeHTML(item.name)}</span>
                <strong>× ${escapeHTML(item.quantity)}</strong>
            </div>
        `).join("");

        const isQR = order.source === "qr";

        const pickupText = isQR
            ? `테이블 ${escapeHTML(order.table_number)}`
            : "키오스크 · 앞쪽 수령";

        const paymentText =
            order.payment_method === "cash"
                ? "현금"
                : order.payment_method === "transfer"
                    ? "계좌이체"
                    : "미확인";

        const isPaid = order.payment_status === "paid";

        const statusText =
            order.status === "completed"
                ? "제조 완료"
                : order.status === "preparing"
                    ? "제조 중"
                    : "주문 접수";

        const statusClass =
            order.status === "completed"
                ? "status-completed"
                : order.status === "preparing"
                    ? "status-preparing"
                    : "status-received";

        const orderNumber = String(order.order_number).padStart(3, "0");

        card.innerHTML = `
            <div class="order-card-top">
                <div>
                    <span class="order-number-label">ORDER NO.</span>
                    <h3>#${escapeHTML(orderNumber)}</h3>
                </div>

                <span class="order-status ${statusClass}">
                    ${statusText}
                </span>
            </div>

            <div class="order-info">
                <p>
                    <span>주문자</span>
                    <strong>${escapeHTML(order.customer_name)}</strong>
                </p>

                <p>
                    <span>주문 위치</span>
                    <strong>${pickupText}</strong>
                </p>

                <p>
                    <span>결제 방식</span>
                    <strong>${paymentText}</strong>
                </p>

                <p>
                    <span>주문 시간</span>
                    <strong>${formatDate(order.created_at)}</strong>
                </p>
            </div>

            <div class="order-menu">
                <h4>주문 메뉴</h4>
                ${menuHTML}
            </div>

            <div class="order-total">
                <span>총 결제 금액</span>
                <strong>${formatNumber(order.total_price)}원</strong>
            </div>

            <div class="order-payment">
                <span>결제 상태</span>
                <strong class="${isPaid ? "paid-text" : "pending-text"}">
                    ${isPaid ? "결제 완료" : "결제 대기"}
                </strong>
            </div>

            <div class="order-buttons">
                <button
                    class="payment-button"
                    ${isPaid ? "disabled" : ""}
                >
                    ${isPaid ? "결제 확인 완료" : "결제 완료 처리"}
                </button>

                <button
                    class="preparing-button"
                    ${order.status !== "received" ? "disabled" : ""}
                >
                    제조 시작
                </button>

                <button
                    class="completed-button"
                    ${order.status !== "preparing" ? "disabled" : ""}
                >
                    제조 완료
                </button>
            </div>
        `;

        // 결제 완료
        card.querySelector(".payment-button").addEventListener("click", () => {
            updateOrder(order.id, {
                payment_status: "paid",
                paid_at: new Date().toISOString()
            });
        });

        // 제조 시작
        card.querySelector(".preparing-button").addEventListener("click", () => {
            updateOrder(order.id, {
                status: "preparing"
            });
        });

        // 제조 완료
        card.querySelector(".completed-button").addEventListener("click", () => {
            updateOrder(order.id, {
                status: "completed"
            });
        });

        orderList.appendChild(card);
    });
}


// 주문 상태 변경 및 문자 발송
async function updateOrder(orderId, changes) {
    const { error } = await cafeDB
        .from("orders")
        .update(changes)
        .eq("id", orderId);

    if (error) {
        alert("변경 실패: " + error.message);
        return;
    }

    // 제조 완료인 경우에만 문자 발송
    if (changes.status === "completed") {
        const { data, error: smsError } =
            await cafeDB.functions.invoke("send-order-sms", {
                body: {
                    orderId: orderId
                }
            });

        if (smsError) {
            alert(
                "제조 완료 처리 성공!\n" +
                "문자 발송 오류: " + smsError.message
            );
        } else if (data?.success) {
            if (data.skipped) {
                alert("제조 완료 처리 성공!\n문자 수신 미동의 고객입니다.");
            } else if (data.alreadySent) {
                alert("제조 완료 처리 성공!\n이미 문자가 발송된 주문입니다.");
            } else {
                alert("제조 완료 및 문자 발송 요청 성공!");
            }
        } else {
            alert(
                "제조 완료 처리 성공!\n" +
                "문자 발송 실패: " +
                (data?.error || "발송 결과를 확인해 주세요.")
            );
        }
    }

    await loadOrders();
}


// 실시간 주문 감지
function startRealtime() {
    if (orderChannel) return;

    setRealtimeStatus("connecting", "실시간 연결 중...");

    orderChannel = cafeDB
        .channel("admin-orders")
        .on(
            "postgres_changes",
            {
                event: "*",
                schema: "public",
                table: "orders"
            },
            () => {
                // 짧은 시간 안에 이벤트가 여러 번 발생하면
                // 한 번만 새로고침
                clearTimeout(refreshTimer);

                refreshTimer = setTimeout(() => {
                    loadOrders();
                }, 300);
            }
        )
        .subscribe((status) => {
            if (status === "SUBSCRIBED") {
                setRealtimeStatus("connected", "실시간 연결됨");
            } else if (
                status === "CHANNEL_ERROR" ||
                status === "TIMED_OUT"
            ) {
                setRealtimeStatus("error", "실시간 연결 오류");
            } else if (status === "CLOSED") {
                setRealtimeStatus("error", "실시간 연결 종료");
            }
        });
}


// 실시간 상태 표시
function setRealtimeStatus(type, message) {
    const indicator = document.getElementById("realtime-indicator");
    const statusText = document.getElementById("realtime-status");

    indicator.className = "realtime-dot " + type;
    statusText.textContent = message;
}


// 실시간 연결 종료
async function stopRealtime() {
    clearTimeout(refreshTimer);

    if (orderChannel) {
        await cafeDB.removeChannel(orderChannel);
        orderChannel = null;
    }
}


// 새로고침 버튼
refreshButton.addEventListener("click", loadOrders);


// 로그인 상태 확인
async function checkLogin() {
    const { data: { session } } = await cafeDB.auth.getSession();

    if (session) {
        showDashboard();
        await loadOrders();
        startRealtime();
    } else {
        showLogin();
    }
}


checkLogin();
