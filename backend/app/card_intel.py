import json
from typing import Any, Dict

CARD_INTEL_BY_NAME: Dict[str, Dict[str, Any]] = {
    "SBI SimpliSave": {
        "card_visual_theme": "sbi-simplysave",
        "image_url": "",
        "annual_fee": "₹499 + GST",
        "fee_waiver_rule": "Waived on ₹1,00,000 annual spend",
        "reward_rate_summary": "10X RP (~2.5%) on Dining, Movies, Departmental Stores & Grocery; 1 RP / ₹150 elsewhere.",
        "key_perks": [
            "10 Reward Points per ₹150 on Dining, Movies, Departmental Stores & Grocery",
            "1% fuel surcharge waiver on transactions between ₹500 and ₹3,000 (max ₹100/cycle)",
            "Contactless VISA payWave acceptance globally",
        ],
        "fine_print_decoded": [
            "1 RP = ₹0.25; ₹99 + GST redemption fee applies on reward redemptions",
            "Rent payments, fuel, and wallet loads earn 0 reward points",
            "10X accelerated points apply only to listed merchant MCCs",
        ],
    },
    "SBI Cashback CC": {
        "card_visual_theme": "sbi-cashback",
        "image_url": "",
        "annual_fee": "₹999 + GST",
        "fee_waiver_rule": "Waived on ₹2,00,000 annual spend",
        "reward_rate_summary": "5% direct cashback on online spends; 1% on offline spends (auto-credited to statement).",
        "key_perks": [
            "Flat 5% cashback on virtually all online merchants without merchant restrictions",
            "1% cashback on offline POS & tap-to-pay transactions",
            "Auto-credit cashback directly to next statement within 2 days of generation",
        ],
        "fine_print_decoded": [
            "Combined cashback capped at ₹5,000 per billing statement cycle",
            "Excludes Utilities, Insurance, Rent, Fuel, Education, Railways, Jewellery & Wallet loads",
            "Pro route: Buy Amazon Pay GC via Park+ (0% fee) or Magicpin for 5% on excluded bills",
        ],
    },
    "IndusInd CC": {
        "card_visual_theme": "indusind-ltf",
        "image_url": "",
        "annual_fee": "Lifetime Free (LTF)",
        "fee_waiver_rule": "No annual spend condition (LTF)",
        "reward_rate_summary": "1 RP / ₹100 on weekdays & 2 RP / ₹100 on weekends; discounted forex & movie perks.",
        "key_perks": [
            "Zero annual or renewal fee forever (Lifetime Free)",
            "Accelerated weekend reward points on dining and shopping",
            "BookMyShow BOGO / discounted ticket offers (subject to monthly quota)",
        ],
        "fine_print_decoded": [
            "Utilities, Government, Education & Insurance earn capped/reduced reward points",
            "Fuel transactions earn 0 reward points",
            "Reward redemption fee of ₹100 + GST may apply on catalog redemptions",
        ],
    },
    "Amex": {
        "card_visual_theme": "amex-platinum",
        "image_url": "",
        "annual_fee": "₹4,500 + GST",
        "fee_waiver_rule": "Milestone-driven MR bonuses on ₹20,000/mo & annual spend",
        "reward_rate_summary": "1 MR / ₹50 base + 1,000 Bonus MR on ₹20,000 monthly spend & 4×₹1,500 txns.",
        "key_perks": [
            "1,000 Bonus Membership Rewards on 4 transactions of ₹1,500+ in a calendar month",
            "Extra 1,000 MR milestone at ₹20,000 monthly spend (matches ₹20k tracker cap)",
            "Reward Multiplier (2X–5X) on GyFTR vouchers including Amazon Pay & Flipkart",
        ],
        "fine_print_decoded": [
            "Fuel, Insurance, Utilities, and EMI conversions earn 0 base MR points",
            "Amex network acceptance can be lower at small offline POS terminals",
            "Route utilities/gold via GyFTR vouchers or milestone-counted merchants",
        ],
    },
    "UNI Gold X Wave": {
        "card_visual_theme": "uni-wave",
        "image_url": "",
        "annual_fee": "Lifetime Free (LTF)",
        "fee_waiver_rule": "Zero joining & zero annual fee",
        "reward_rate_summary": "0% Forex Markup + Uni Coins / Gold rewards via Uni App milestones.",
        "key_perks": [
            "Zero (0%) Forex Markup on international currency spends",
            "1%–5% effective Uni Coin / 24K digital gold rewards on eligible spends",
            "Sleek metallic Wave card with instant app controls & limit freeze",
        ],
        "fine_print_decoded": [
            "Rent, Wallet loads, Cash advances & Fuel do not earn Uni Coins",
            "Dynamic Currency Conversion (DCC) if billed in INR abroad still carries markup",
            "Shares overall ₹2.53L credit line with UNI Gold X UPI",
        ],
    },
    "UNI Gold X UPI": {
        "card_visual_theme": "uni-upi",
        "image_url": "",
        "annual_fee": "Lifetime Free (Virtual)",
        "fee_waiver_rule": "Zero annual fee (Virtual Companion)",
        "reward_rate_summary": "Instant UPI Scan & Pay on credit line with Uni Coin rewards on merchant QRs.",
        "key_perks": [
            "Instant virtual card ready for UPI Scan & Pay at merchant QRs",
            "Up to 45 days interest-free credit on daily UPI merchant spends",
            "Unified statement & ₹2.53L shared limit with UNI Gold X Wave",
        ],
        "fine_print_decoded": [
            "Person-to-Person (P2P) UPI transfers are blocked on credit-linked UPI",
            "Small merchant spends below ₹50 and rent/wallet MCCs earn 0 rewards",
            "Keep combined Wave + UPI utilization below 30% for optimal credit score",
        ],
    },
    "HDFC Regalia Gold": {
        "card_visual_theme": "regalia-gold",
        "image_url": "",
        "annual_fee": "₹2,500 + GST",
        "fee_waiver_rule": "Waived on ₹4,00,000 annual spend",
        "reward_rate_summary": "4 RP / ₹150 base + 5X (20 RP / ₹150) at Nykaa, Myntra, M&S & Reliance Digital.",
        "key_perks": [
            "12 complimentary domestic + 6 Priority Pass international lounge visits/year",
            "Quarterly ₹1,500 Marriott/Myntra/M&S/Reliance voucher on ₹1.5L spend",
            "Annual ₹5,000 flight voucher on ₹5L & another ₹5,000 on ₹7.5L spend",
        ],
        "fine_print_decoded": [
            "Rent, Govt, and Fuel earn 0 RP (and Rent incurs a 1% HDFC surcharge)",
            "Utilities capped at 2,000 RP/month; Insurance capped at 5,000 RP/day",
            "SmartBuy flight/hotel redemption gives ₹0.50/RP vs ₹0.20/RP statement cash",
        ],
    },
    "Kotak PVR Inox": {
        "card_visual_theme": "kotak-pvr",
        "image_url": "",
        "annual_fee": "₹499 + GST",
        "fee_waiver_rule": "Waived on ₹1,00,000 annual spend",
        "reward_rate_summary": "2 Free PVR INOX tickets on ₹10,000 monthly spend + 15% off F&B & 5% off tickets.",
        "key_perks": [
            "Up to 24 complimentary PVR INOX movie tickets/year (2 per ₹10k/mo milestone)",
            "15% instant discount on Food & Beverages at PVR INOX cinemas",
            "5% instant discount on PVR INOX movie tickets booked online/in-cinema",
        ],
        "fine_print_decoded": [
            "Fuel, Rent, Wallet loads & EMI spends are excluded from ₹10k ticket milestone",
            "Free movie coupon codes expire if not redeemed within their validity window",
            "No base cashback/reward points outside the PVR INOX milestone structure",
        ],
    },
    "Swiggy ORANGE HDFC CC": {
        "card_visual_theme": "swiggy-hdfc",
        "image_url": "",
        "annual_fee": "Lifetime Free (LTF)",
        "fee_waiver_rule": "Lifetime Free offer (₹500 waived)",
        "reward_rate_summary": "10% cashback on Swiggy; 5% on Amazon/Flipkart/Myntra; 1% on other spends.",
        "key_perks": [
            "10% cashback on Swiggy Food, Instamart, Dineout & Genie (cap ₹1,500/mo)",
            "5% cashback on top online shopping MCCs — Amazon, Flipkart, Myntra, Nykaa (cap ₹1,500/mo)",
            "1% cashback on other eligible offline/online spends (cap ₹500/mo)",
        ],
        "fine_print_decoded": [
            "Rent, Fuel, Jewellery, Wallet loads, Govt & EMI transactions earn 0% cashback",
            "Each cashback tier has a strict monthly billing-cycle cap (₹1,500 / ₹1,500 / ₹500)",
            "Personal tracker note: ₹2,500/mo shared budget cap (Brother's)",
        ],
    },
}


def get_default_card_intel(card_name: str) -> Dict[str, Any]:
    intel = CARD_INTEL_BY_NAME.get(card_name)
    if intel:
        return {
            "card_visual_theme": intel["card_visual_theme"],
            "image_url": intel["image_url"],
            "annual_fee": intel["annual_fee"],
            "fee_waiver_rule": intel["fee_waiver_rule"],
            "reward_rate_summary": intel["reward_rate_summary"],
            "key_perks": json.dumps(intel["key_perks"], ensure_ascii=False),
            "fine_print_decoded": json.dumps(intel["fine_print_decoded"], ensure_ascii=False),
        }
    return {
        "card_visual_theme": "obsidian-default",
        "image_url": "",
        "annual_fee": "Check issuer",
        "fee_waiver_rule": "Standard terms",
        "reward_rate_summary": "Standard base rewards",
        "key_perks": "[]",
        "fine_print_decoded": "[]",
    }


CARD_OFFICIAL_URLS: Dict[str, str] = {
    "SBI Cashback CC": "https://www.sbicard.com/en/personal/credit-cards/rewards/cashback-sbi-card.page",
    "SBI SimpliSave": "https://www.sbicard.com/en/personal/credit-cards/shopping/simplysave-sbi-card.page",
    "HDFC Regalia Gold": "https://www.hdfcbank.com/personal/pay/cards/credit-cards/regalia-gold-credit-card",
    "Swiggy ORANGE HDFC CC": "https://www.hdfcbank.com/personal/pay/cards/credit-cards/swiggy-hdfc-bank-credit-card",
    "Kotak PVR Inox": "https://www.kotak.com/en/personal-banking/cards/credit-cards/pvr-inox-kotak-credit-card.html",
    "UNI Gold X Wave": "https://www.uni.cards/",
    "UNI Gold X UPI": "https://www.uni.cards/",
    "IndusInd CC": "https://www.indusind.com/in/en/personal/cards/credit-card.html",
    "Amex": "https://www.americanexpress.com/en-in/credit-cards/",
}
