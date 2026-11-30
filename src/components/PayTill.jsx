/**
 * How to pay a pharmacy yourself, from your own M-Pesa menu: its Buy Goods
 * till, and its Paybill with the account to use when it has one, each with a
 * Copy button. Receives { branch, account?, amountText? }: `account` replaces
 * the Paybill's own account (an order's number, after checkout).
 */
import CopyButton from "./CopyButton.jsx";
import MpesaChip from "./MpesaChip.jsx";

export default function PayTill({ branch, account = "", amountText = "" }) {
  const buyGoods = branch?.mpesa?.buyGoods || null;
  const paybill = branch?.mpesa?.paybill?.number ? branch.mpesa.paybill : null;
  const paybillAccount = account || paybill?.account || "";
  if (!buyGoods && !paybill) return null;

  return (
    <div className="pay-till">
      <p className="pt-head">
        <MpesaChip />
        <span>
          {branch.name}
          {amountText ? (
            <>
              {" "}
              · amount <b className="nowrap">{amountText}</b>
            </>
          ) : null}
        </span>
      </p>
      {buyGoods ? (
        <div className="pt-row">
          <span>Buy Goods till</span>
          <b>{buyGoods}</b>
          <CopyButton value={buyGoods} label={`Copy ${branch.shortName}’s till number`} />
        </div>
      ) : null}
      {paybill ? (
        <div className="pt-row">
          <span>{buyGoods ? "Or Paybill" : "Paybill"}</span>
          <b>{paybill.number}</b>
          <CopyButton value={paybill.number} label="Copy the Paybill number" />
        </div>
      ) : null}
      {paybill && paybillAccount ? (
        <div className="pt-row">
          <span>Account</span>
          <b>{paybillAccount}</b>
          <CopyButton value={paybillAccount} label="Copy the account number" />
        </div>
      ) : null}
    </div>
  );
}
