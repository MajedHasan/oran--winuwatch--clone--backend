// controllers/dashboardController.js
import Bid from "../models/Bid.js";
import Competition from "../models/Competition.js";
import User from "../models/User.js";

/**
 * Helper: format remaining time as "Xd Yh Zm" or "Xh Ym"
 */
function formatTimeDiff(ms) {
  if (ms <= 0) return "0m";
  const days = Math.floor(ms / (1000 * 60 * 60 * 24));
  const hours = Math.floor((ms / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((ms / (1000 * 60)) % 60);
  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

/**
 * GET /api/dashboard/stats
 * Protected: expects protect middleware to set req.user
 */
export async function getUserDashboardStats(req, res, next) {
  try {
    const userId = req.user && req.user._id;
    if (!userId) return res.status(401).json({ message: "Unauthorized" });

    // Fetch user (wallet, name)
    const user = await User.findById(userId).select("name walletBalance email");

    // Fetch user's bids (sorted recent first). We intentionally do NOT rely on
    // every bid having a populated competition object; treat competition as id or object.
    const bids = await Bid.find({ user: userId })
      .sort({ createdAt: -1 })
      .lean();

    const now = Date.now();

    // Build a set of competition IDs referenced by the user's bids
    const compIdSet = new Set();
    for (const b of bids) {
      // b.competition can be an ObjectId, string, or populated object
      if (!b.competition) continue;
      const cid =
        typeof b.competition === "object"
          ? String(b.competition._id ?? b.competition)
          : String(b.competition);
      if (cid) compIdSet.add(cid);
    }
    const compIds = Array.from(compIdSet);

    // If there are referenced competitions, fetch those competitions and pick upcoming ones.
    let upcomingCompetitions = [];
    if (compIds.length > 0) {
      upcomingCompetitions = await Competition.find({
        _id: { $in: compIds },
        drawDate: { $gt: new Date() }, // upcoming draws only
      })
        .select("title drawDate status")
        .lean();
    }

    // Create a quick lookup set for upcoming competition ids
    const upcomingIdSet = new Set(
      upcomingCompetitions.map((c) => String(c._id))
    );

    // ACTIVE ENTRIES: sum of tickets (or quantity) across the user's bids that point to upcoming competitions
    let activeEntries = 0;
    for (const b of bids) {
      const bidCompId =
        typeof b.competition === "object"
          ? String(b.competition._id ?? b.competition)
          : String(b.competition);
      if (!bidCompId) continue;
      if (!upcomingIdSet.has(bidCompId)) continue;
      if (Array.isArray(b.tickets)) activeEntries += b.tickets.length;
      else if (typeof b.quantity === "number") activeEntries += b.quantity;
      else activeEntries += 1;
    }

    // NEXT DRAW: find the soonest upcoming competition from upcomingCompetitions
    let nextDrawIn = "N/A";
    if (upcomingCompetitions.length > 0) {
      upcomingCompetitions.sort(
        (a, b) =>
          new Date(a.drawDate).getTime() - new Date(b.drawDate).getTime()
      );
      const next = upcomingCompetitions[0];
      const diff = new Date(next.drawDate).getTime() - now;
      nextDrawIn = formatTimeDiff(diff);
    }

    // TOTAL WINS: count bids where result === 'won' OR tickets marked isWinner
    const totalWinsByBid = await Bid.countDocuments({
      user: userId,
      result: "won",
    });
    // (optional) also count winning tickets if you want ticket-level wins:
    // const winTickets = await Bid.aggregate([...])
    const totalWins = totalWinsByBid;

    // Win rate trend (last 7 days) — count bids created per day as a simple proxy
    const last7Days = [...Array(7)].map((_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i));
      d.setHours(0, 0, 0, 0);
      return d;
    });
    const winRateTrend = await Promise.all(
      last7Days.map(async (start) => {
        const end = new Date(start);
        end.setHours(23, 59, 59, 999);
        return await Bid.countDocuments({
          user: userId,
          createdAt: { $gte: start, $lte: end },
        });
      })
    );

    // Recent biddings: last 6 bids (map to the shape frontend expects)
    const recentBiddings = bids.slice(0, 6).map((b) => {
      // try to extract competition title: prefer populated object, otherwise lookup from upcomingCompetitions
      let compTitle = null;
      if (b.competition && typeof b.competition === "object") {
        compTitle =
          b.competition.title ?? String(b.competition._id ?? b.competition);
      } else if (b.competition) {
        const found = upcomingCompetitions.find(
          (c) => String(c._id) === String(b.competition)
        );
        compTitle = found ? found.title : String(b.competition);
      }
      return {
        _id: b._id,
        competition: compTitle ? { title: compTitle, id: b.competition } : null,
        tickets: Array.isArray(b.tickets) ? b.tickets.length : b.quantity || 0,
        amount: Number(b.totalPrice || 0),
        date: b.createdAt,
        status: b.paymentStatus || b.result || "pending",
      };
    });

    return res.json({
      userName: user?.name || "Collector",
      walletBalance: Number(user?.walletBalance || 0),
      walletBalanceDelta: 0, // placeholder
      activeEntries,
      activeEntriesDelta: 0, // placeholder
      totalWins,
      totalWinsDelta: 0, // placeholder
      nextDrawIn,
      winRateTrend,
      recentBiddings,
    });
  } catch (err) {
    next(err);
  }
}

export default { getUserDashboardStats };
