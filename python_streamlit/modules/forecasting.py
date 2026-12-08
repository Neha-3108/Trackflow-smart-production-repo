import datetime
import sqlite3
from typing import Dict, Any, Optional
import numpy as np
import pandas as pd
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

def _fit_ridge_seasonal(df: pd.DataFrame, horizon: int):
    df = df.copy()
    df["t"] = np.arange(len(df))
    df["dow"] = pd.to_datetime(df["record_date"]).dt.dayofweek
    X = pd.get_dummies(df[["t", "dow"]], columns=["dow"], drop_first=False, dtype=float)
    for col in [f"dow_{i}" for i in range(7)]:
        if col not in X.columns:
            X[col] = 0.0
    cols = ["t"] + [f"dow_{i}" for i in range(7)]
    X = X[cols]
    y = df["demand"].values

    model = Ridge(alpha=1.0)
    model.fit(X, y)
    fitted = np.maximum(0, model.predict(X))
    resid_std = float(np.std(y - fitted)) if len(y) > 2 else max(2.0, float(np.mean(y) * 0.2))

    last_dt = pd.to_datetime(df["record_date"].iloc[-1])
    future_rows = []
    for h in range(1, horizon + 1):
        dt = last_dt + datetime.timedelta(days=h)
        row = {"t": len(df) - 1 + h}
        for i in range(7):
            row[f"dow_{i}"] = 1.0 if dt.dayofweek == i else 0.0
        future_rows.append((dt.strftime("%Y-%m-%d"), row))

    X_fut = pd.DataFrame([r[1] for r in future_rows])[cols]
    preds = np.maximum(0, np.round(model.predict(X_fut))).astype(int)
    dates = [r[0] for r in future_rows]
    return dates, preds, max(resid_std, 1.5)

def generate_forecast(
    conn: sqlite3.Connection,
    product_id: int,
    branch_id: Optional[int],
    horizon_days: int = 30,
) -> Dict[str, Any]:
    if branch_id is not None:
        rows = conn.execute(
            """SELECT record_date, SUM(demand_qty) as demand, SUM(sales_qty) as sales, SUM(production_qty) as production
               FROM operations_records WHERE product_id = ? AND branch_id = ?
               GROUP BY record_date ORDER BY record_date ASC""",
            (product_id, branch_id),
        ).fetchall()
    else:
        rows = conn.execute(
            """SELECT record_date, SUM(demand_qty) as demand, SUM(sales_qty) as sales, SUM(production_qty) as production
               FROM operations_records WHERE product_id = ?
               GROUP BY record_date ORDER BY record_date ASC""",
            (product_id,),
        ).fetchall()

    df = pd.DataFrame(rows, columns=["record_date", "demand", "sales", "production"])
    if df.empty:
        return {"status": "insufficient", "warning": "No historical data found.", "history": df, "forecast": pd.DataFrame(), "metrics": {}}

    if len(df) < 5:
        avg = max(0, int(round(df["demand"].mean())))
        last_dt = pd.to_datetime(df["record_date"].iloc[-1])
        fc_rows = [
            {
                "record_date": (last_dt + datetime.timedelta(days=h)).strftime("%Y-%m-%d"),
                "predicted": avg,
                "lower": max(0, int(round(avg * 0.6))),
                "upper": int(round(avg * 1.4)),
            }
            for h in range(1, horizon_days + 1)
        ]
        return {
            "status": "insufficient",
            "warning": f"Only {len(df)} data points available. At least 10 days needed for holdout validation.",
            "history": df,
            "forecast": pd.DataFrame(fc_rows),
            "metrics": {},
            "model_label": "Baseline Average (Low Data Mode)",
        }

    metrics = {}
    status = "sufficient"
    warning = None
    if len(df) >= 10:
        split = max(6, int(len(df) * 0.8))
        train_df, test_df = df.iloc[:split], df.iloc[split:]
        _, test_preds, _ = _fit_ridge_seasonal(train_df, len(test_df))
        y_true = test_df["demand"].values
        mae = round(float(mean_absolute_error(y_true, test_preds)), 2)
        rmse = round(float(np.sqrt(mean_squared_error(y_true, test_preds))), 2)
        nz = y_true > 0
        mape = round(float(np.mean(np.abs((y_true[nz] - test_preds[nz]) / y_true[nz])) * 100), 2) if np.any(nz) else None
        r2 = round(float(r2_score(y_true, test_preds)), 3) if len(y_true) > 1 else None
        metrics = {"mae": mae, "rmse": rmse, "mape": mape, "r2": r2, "test_points": len(y_true)}
    else:
        status = "limited"
        warning = f"Only {len(df)} days available; holdout validation requires >= 10 days."

    dates, preds, std = _fit_ridge_seasonal(df, horizon_days)
    fc_rows = []
    for idx, (dt_str, val) in enumerate(zip(dates, preds)):
        margin = int(round(1.96 * std * np.sqrt(1 + idx * 0.04)))
        fc_rows.append(
            {
                "record_date": dt_str,
                "predicted": int(val),
                "lower": max(0, int(val) - margin),
                "upper": int(val) + margin,
            }
        )

    return {
        "status": status,
        "warning": warning,
        "history": df,
        "forecast": pd.DataFrame(fc_rows),
        "metrics": metrics,
        "model_label": "Scikit-learn Ridge Regression + Day-of-Week Seasonality",
    }
