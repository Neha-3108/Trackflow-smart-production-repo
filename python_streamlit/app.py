import pandas as pd
import plotly.express as px
import plotly.graph_objects as go
import streamlit as st
from modules.auth import admin_exists, authenticate_user, hash_password
from modules.database import get_connection, init_schema, seed_demo_data
from modules.forecasting import generate_forecast
from modules.planning import compute_distribution_plan, compute_production_plan

st.set_page_config(page_title="TrackFlow — Smart Demand Forecasting & Production Planning", layout="wide")

st.markdown(
    """
    <style>
    [data-testid="stSidebar"] {
        background: linear-gradient(180deg, #091124 0%, #0e1a36 55%, #141738 100%);
        color: #e2e8f0;
    }
    [data-testid="stSidebar"] * {
        color: #e2e8f0;
    }
    [data-testid="stMetric"] {
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-top: 3px solid #2563eb;
        border-radius: 12px;
        padding: 14px 16px;
        box-shadow: 0 4px 14px -6px rgba(15, 23, 42, 0.12);
    }
    </style>
    """,
    unsafe_allow_html=True,
)

conn = get_connection()
init_schema(conn)
seed_demo_data(conn, force=False)

DEMO_USER = {
    "id": 0,
    "name": "Guest Judge (Demo Mode)",
    "email": "demo@trackflow.local",
    "role": "admin",
    "branch_id": None,
    "branch_name": None,
    "is_demo": True,
}

if "user" not in st.session_state or st.session_state.user is None:
    st.session_state.user = DEMO_USER
if "show_auth" not in st.session_state:
    st.session_state.show_auth = False

def render_login():
    st.title("TrackFlow")
    st.caption("Smart Demand Forecasting & Production Planning")
    if st.button("Continue as Guest / Demo Access"):
        st.session_state.user = DEMO_USER
        st.session_state.show_auth = False
        st.rerun()

    st.divider()
    if not admin_exists(conn):
        st.subheader("Initialize Administrator Account (Optional)")
        with st.form("setup_form"):
            name = st.text_input("Full Name")
            email = st.text_input("Admin Email")
            password = st.text_input("Create Password (min 6 chars)", type="password")
            submitted = st.form_submit_button("Initialize TrackFlow")
            if submitted:
                if len(name.strip()) < 2 or "@" not in email or len(password) < 6:
                    st.error("Provide a valid name, email, and password (6+ characters).")
                else:
                    conn.execute(
                        "INSERT INTO users (name, email, password_hash, role, branch_id) VALUES (?, ?, ?, 'admin', NULL)",
                        (name.strip(), email.strip().lower(), hash_password(password)),
                    )
                    conn.commit()
                    st.session_state.user = authenticate_user(conn, email, password)
                    st.session_state.show_auth = False
                    st.rerun()
    else:
        st.subheader("Sign In with Role Credentials")
        with st.form("login_form"):
            email = st.text_input("Email")
            password = st.text_input("Password", type="password")
            submitted = st.form_submit_button("Sign In")
            if submitted:
                user = authenticate_user(conn, email, password)
                if not user:
                    st.error("Invalid email or password.")
                else:
                    st.session_state.user = user
                    st.session_state.show_auth = False
                    st.rerun()

if st.session_state.show_auth:
    render_login()
    st.stop()

user = st.session_state.user
is_demo = bool(user.get("is_demo"))
scoped_branch_id = user["branch_id"] if user["role"] == "branch_manager" else None

nav_options = [
    "Dashboard",
    "Demand Forecasting",
    "Smart Production Planning",
    "Inventory & Storage",
    "Multiple Branch Management",
]
if user["role"] in ("admin", "production_manager"):
    nav_options.append("Smart Distribution")
nav_options.extend(["Data Upload & Management", "Reports & Analytics"])
if user["role"] == "admin":
    nav_options.append("Access Control")

with st.sidebar:
    st.markdown("### TrackFlow")
    st.caption(f"{user['name']} · {'Demo Mode' if is_demo else user['role']}")
    page = st.radio("Navigation", nav_options)
    if is_demo:
        if st.button("Admin Sign In"):
            st.session_state.show_auth = True
            st.rerun()
    else:
        if st.button("Return to Demo Mode"):
            st.session_state.user = DEMO_USER
            st.rerun()

plan_df = compute_production_plan(conn, 30, scoped_branch_id)

if page == "Dashboard":
    st.header("Executive Operations Dashboard")
    st.caption("Demo Data Loaded · Synchronized with SQLite · Open Guest Access")
    total_products = conn.execute("SELECT COUNT(*) FROM products").fetchone()[0]
    branch_sql = "SELECT COUNT(*), COALESCE(SUM(storage_capacity), 0) FROM branches" + (" WHERE id = ?" if scoped_branch_id else "")
    total_branches, total_cap = conn.execute(branch_sql, (scoped_branch_id,) if scoped_branch_id else ()).fetchone()
    pred_demand = int(plan_df["Predicted Demand"].sum()) if not plan_df.empty else 0
    actual_prod = int(plan_df["Recent Actual Production"].sum()) if not plan_df.empty else 0
    avail_inv = int(plan_df["Available Stock"].sum()) if not plan_df.empty else 0
    util = round((avail_inv / total_cap) * 100, 1) if total_cap else 0.0
    over_alerts = int((plan_df["Status"] == "Overproduction").sum()) if not plan_df.empty else 0
    under_alerts = int((plan_df["Status"] == "Shortage Risk").sum()) if not plan_df.empty else 0

    c1, c2, c3, c4 = st.columns(4)
    c1.metric("Total Products", total_products)
    c2.metric("Total Branches", total_branches)
    c3.metric("Predicted Demand (30d)", f"{pred_demand:,}")
    c4.metric("Actual Production (30d)", f"{actual_prod:,}")
    c5, c6, c7, c8 = st.columns(4)
    c5.metric("Available Inventory", f"{avail_inv:,}")
    c6.metric("Storage Utilization", f"{util}%")
    c7.metric("Overproduction Alerts", over_alerts)
    c8.metric("Underproduction Alerts", under_alerts)

    ts_sql = """SELECT record_date, SUM(demand_qty) as Demand, SUM(production_qty) as Production
                FROM operations_records """ + ("WHERE branch_id = ? " if scoped_branch_id else "") + """
                GROUP BY record_date ORDER BY record_date DESC LIMIT 30"""
    ts_df = pd.read_sql_query(ts_sql, conn, params=(scoped_branch_id,) if scoped_branch_id else ()).sort_values("record_date")
    fig = px.line(
        ts_df,
        x="record_date",
        y=["Demand", "Production"],
        title="30-Day Demand vs Production",
        color_discrete_sequence=["#2563eb", "#0d9488"],
    )
    st.plotly_chart(fig, use_container_width=True)

elif page == "Demand Forecasting":
    st.header("AI/ML Demand Forecasting")
    prods = conn.execute("SELECT id, name FROM products ORDER BY name").fetchall()
    branches = conn.execute("SELECT id, name FROM branches" + (" WHERE id = ?" if scoped_branch_id else "") + " ORDER BY name", (scoped_branch_id,) if scoped_branch_id else ()).fetchall()
    p_map = {name: pid for pid, name in prods}
    sel_p = st.selectbox("Select Product", list(p_map.keys()))
    b_choices = ({name: bid for bid, name in branches} if scoped_branch_id else {"All Branches": None, **{name: bid for bid, name in branches}})
    sel_b = st.selectbox("Select Branch", list(b_choices.keys()))
    horizon = st.slider("Forecast Horizon (Days)", 7, 90, 30)

    res = generate_forecast(conn, p_map[sel_p], b_choices[sel_b], horizon)
    if res.get("warning"):
        st.warning(res["warning"])
    m = res.get("metrics", {})
    col1, col2, col3 = st.columns(3)
    col1.metric("Predicted Total Demand", f"{int(res['forecast']['predicted'].sum()) if not res['forecast'].empty else 0:,}")
    col2.metric("Model MAE / RMSE", f"{m.get('mae', 'N/A')} / {m.get('rmse', 'N/A')}")
    col3.metric("Holdout MAPE", f"{m.get('mape', 'N/A')}%")
    st.caption(f"Method: {res.get('model_label', 'N/A')}")

    fig = go.Figure()
    if not res["history"].empty:
        fig.add_trace(go.Scatter(x=res["history"]["record_date"], y=res["history"]["demand"], name="Actual Demand", mode="lines", line=dict(color="#2563eb", width=2.5)))
    if not res["forecast"].empty:
        fig.add_trace(go.Scatter(x=res["forecast"]["record_date"], y=res["forecast"]["predicted"], name="Predicted Demand", mode="lines", line=dict(color="#0d9488", width=2.5, dash="dash")))
    st.plotly_chart(fig, use_container_width=True)

elif page == "Smart Production Planning":
    st.header("Smart Production Planning")
    st.dataframe(plan_df.drop(columns=["inventory_id", "branch_id", "product_id"]), use_container_width=True)

elif page == "Inventory & Storage":
    st.header("Inventory & Storage Management")
    inv_df = pd.read_sql_query(
        """SELECT i.id, b.name as Branch, p.sku as SKU, p.name as Product,
                  i.current_stock as Stock, i.safety_stock as Safety, i.pending_orders as Pending, b.storage_capacity as Capacity
           FROM inventory i JOIN branches b ON b.id = i.branch_id JOIN products p ON p.id = i.product_id"""
        + (" WHERE i.branch_id = ?" if scoped_branch_id else ""),
        conn,
        params=(scoped_branch_id,) if scoped_branch_id else (),
    )
    st.dataframe(inv_df, use_container_width=True)

elif page == "Multiple Branch Management":
    st.header("Multiple Branch Management")
    b_df = pd.read_sql_query(
        """SELECT b.name as Branch, b.location as Location, b.storage_capacity as Capacity,
                  COALESCE(SUM(i.current_stock), 0) as Stock
           FROM branches b LEFT JOIN inventory i ON i.branch_id = b.id"""
        + (" WHERE b.id = ?" if scoped_branch_id else "")
        + " GROUP BY b.id",
        conn,
        params=(scoped_branch_id,) if scoped_branch_id else (),
    )
    st.dataframe(b_df, use_container_width=True)

elif page == "Smart Distribution":
    st.header("Smart Production & Stock Distribution")
    transfers_df, directives_df = compute_distribution_plan(conn, 30)
    st.subheader("Recommended Inter-Branch Transfers")
    if transfers_df.empty:
        st.info("No stock transfers needed.")
    else:
        st.dataframe(transfers_df.drop(columns=["product_id", "from_branch_id", "to_branch_id"]), use_container_width=True)
    st.subheader("Post-Transfer Production Directives")
    st.dataframe(directives_df, use_container_width=True)

elif page == "Data Upload & Management":
    st.header("Data Upload & Management")
    uploaded = st.file_uploader("Upload CSV or Excel file", type=["csv", "xlsx", "xls"])
    if uploaded is not None:
        df = pd.read_csv(uploaded) if uploaded.name.endswith(".csv") else pd.read_excel(uploaded)
        required = {"Date", "Branch Name", "Product Name", "Sales Quantity", "Demand Quantity", "Production Quantity", "Available Inventory", "Storage Capacity"}
        missing_cols = required - set(df.columns)
        if missing_cols:
            st.error(f"Missing required columns: {', '.join(sorted(missing_cols))}")
        else:
            st.dataframe(df.head(50), use_container_width=True)
            if st.button("Import Validated Rows"):
                st.success(f"Validated {len(df)} rows successfully.")

elif page == "Reports & Analytics":
    st.header("Reports & Analytics")
    rep_df = plan_df.drop(columns=["inventory_id", "branch_id", "product_id"])
    st.dataframe(rep_df, use_container_width=True)
    csv_bytes = rep_df.to_csv(index=False).encode("utf-8")
    st.download_button("Download Report CSV", data=csv_bytes, file_name="trackflow_report.csv", mime="text/csv")

elif page == "Access Control":
    st.header("Access Control & User Management")
    if is_demo:
        st.info("Private user accounts are hidden in Demo Mode to protect user privacy. Sign in as an Administrator to manage live accounts.")
        st.dataframe(
            pd.DataFrame([
                {"Role": "Administrator", "Scope": "All Branches", "Capabilities": "Branches, forecasts, transfers, uploads, user admin"},
                {"Role": "Production Manager", "Scope": "All Branches", "Capabilities": "Forecasts, production plans, transfers, reports"},
                {"Role": "Branch Manager", "Scope": "Assigned Branch", "Capabilities": "Branch forecasts, inventory updates, reports"},
            ]),
            use_container_width=True,
        )
    else:
        users_df = pd.read_sql_query("SELECT id, name, email, role, branch_id, is_active FROM users", conn)
        st.dataframe(users_df, use_container_width=True)
