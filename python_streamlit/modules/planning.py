import sqlite3
from typing import Optional, Tuple
import pandas as pd
from modules.forecasting import generate_forecast

def compute_production_plan(
    conn: sqlite3.Connection,
    horizon_days: int = 30,
    branch_id: Optional[int] = None,
) -> pd.DataFrame:
    branch_caps = {
        r[0]: (r[1], r[2])
        for r in conn.execute(
            """SELECT b.id, b.storage_capacity, COALESCE(SUM(i.current_stock), 0)
               FROM branches b LEFT JOIN inventory i ON i.branch_id = b.id
               GROUP BY b.id"""
        ).fetchall()
    }

    query = """
        SELECT i.id, i.branch_id, b.name, p.id, p.sku, p.name,
               i.current_stock, i.safety_stock, i.pending_orders
        FROM inventory i
        JOIN branches b ON b.id = i.branch_id
        JOIN products p ON p.id = i.product_id
    """
    params = ()
    if branch_id is not None:
        query += " WHERE i.branch_id = ?"
        params = (branch_id,)
    query += " ORDER BY b.name, p.name"

    rows = conn.execute(query, params).fetchall()
    records = []
    for inv_id, b_id, b_name, p_id, sku, p_name, stock, safety, pending in rows:
        fc = generate_forecast(conn, p_id, b_id, horizon_days)
        pred_demand = int(fc["forecast"]["predicted"].sum()) if not fc["forecast"].empty else 0
        total_req = pred_demand + pending + safety
        raw_rec = max(0, total_req - stock)

        recent_prod = conn.execute(
            """SELECT COALESCE(SUM(production_qty), 0) FROM (
                 SELECT production_qty FROM operations_records
                 WHERE branch_id = ? AND product_id = ?
                 ORDER BY record_date DESC LIMIT ?
               )""",
            (b_id, p_id, horizon_days),
        ).fetchone()[0]

        cap, used = branch_caps.get(b_id, (0, 0))
        rem_cap = max(0, cap - used)
        rec_prod = min(raw_rec, rem_cap)

        status = "Optimal"
        if raw_rec > recent_prod * 1.15 and stock < total_req * 0.65:
            status = "Shortage Risk"
        elif recent_prod > raw_rec * 1.25 and stock > total_req:
            status = "Overproduction"

        if raw_rec == 0:
            rationale = f"Hold production: stock ({stock}) covers demand ({pred_demand}) + pending ({pending}) + safety ({safety})."
        else:
            rationale = f"Produce {rec_prod}: need ({total_req}) minus stock ({stock}); bounded by {rem_cap} free storage."

        records.append(
            {
                "inventory_id": inv_id,
                "branch_id": b_id,
                "Branch": b_name,
                "product_id": p_id,
                "SKU": sku,
                "Product": p_name,
                "Predicted Demand": pred_demand,
                "Available Stock": stock,
                "Pending Orders": pending,
                "Safety Stock": safety,
                "Recommended Production": rec_prod,
                "Recent Actual Production": recent_prod,
                "Remaining Storage": rem_cap,
                "Status": status,
                "Rationale": rationale,
            }
        )
    return pd.DataFrame(records)

def compute_distribution_plan(conn: sqlite3.Connection, horizon_days: int = 30) -> Tuple[pd.DataFrame, pd.DataFrame]:
    plan_df = compute_production_plan(conn, horizon_days, None)
    if plan_df.empty:
        return pd.DataFrame(), pd.DataFrame()

    free_storage = dict(zip(plan_df["branch_id"], plan_df["Remaining Storage"]))
    transfers = []
    directives = []
    remaining_deficits = []

    for p_id, group in plan_df.groupby("product_id"):
        surpluses = []
        deficits = []
        for _, row in group.iterrows():
            req = row["Predicted Demand"] + row["Pending Orders"] + row["Safety Stock"]
            net = row["Available Stock"] - req
            if net > 25:
                surpluses.append({"row": row, "excess": int(net)})
            elif net < 0:
                deficits.append({"row": row, "shortage": int(abs(net))})

        surpluses.sort(key=lambda x: x["excess"], reverse=True)
        deficits.sort(key=lambda x: x["shortage"], reverse=True)

        for d in deficits:
            need = d["shortage"]
            dst = d["row"]
            for s in surpluses:
                if need <= 0 or s["excess"] <= 0:
                    continue
                src = s["row"]
                dst_free = free_storage.get(dst["branch_id"], 0)
                qty = min(need, s["excess"], dst_free)
                if qty < 10:
                    continue
                transfers.append(
                    {
                        "product_id": int(p_id),
                        "from_branch_id": int(src["branch_id"]),
                        "to_branch_id": int(dst["branch_id"]),
                        "Product": dst["Product"],
                        "From Branch": src["Branch"],
                        "To Branch": dst["Branch"],
                        "Transfer Qty": int(qty),
                        "Reason": f"{src['Branch']} has {s['excess']} surplus units; satisfies {dst['Branch']} shortage within {dst_free} free storage.",
                    }
                )
                s["excess"] -= qty
                need -= qty
                free_storage[dst["branch_id"]] = dst_free - qty
                free_storage[src["branch_id"]] = free_storage.get(src["branch_id"], 0) + qty

            if need > 0:
                remaining_deficits.append((dst, need))

    for dst, need in remaining_deficits:
        dst_free = free_storage.get(dst["branch_id"], 0)
        prod_qty = min(need, dst_free)
        if prod_qty > 0:
            directives.append(
                {
                    "Branch": dst["Branch"],
                    "Product": dst["Product"],
                    "Post-Transfer Deficit": need,
                    "Recommended Production": prod_qty,
                    "Reason": f"Residual shortage after transfers; within {dst_free} free storage.",
                }
            )
            free_storage[dst["branch_id"]] = dst_free - prod_qty

    return pd.DataFrame(transfers), pd.DataFrame(directives)
