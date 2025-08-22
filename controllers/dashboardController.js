import User from "../models/User.js";
import Competition from "../models/Competition.js";
import Bidding from "../models/Bid.js";
import Transaction from "../models/Transaction.js";

// Helper: format date as YYYY-MM-DD
const formatDate = (date) => date.toISOString().split("T")[0];

export const getDashboardStats = async (req, res) => {
  try {
    const today = new Date();
    const last7Days = [...Array(7)]
      .map((_, i) => {
        const d = new Date(today);
        d.setDate(today.getDate() - i);
        return formatDate(d);
      })
      .reverse();

    // Users stats
    const totalUsers = await User.countDocuments();
    const newUsersToday = await User.countDocuments({
      createdAt: { $gte: new Date(today.setHours(0, 0, 0, 0)) },
    });

    // Competitions
    const activeCompetitions = await Competition.countDocuments({
      status: "active",
    });
    const competitionsEnded = await Competition.countDocuments({
      status: "ended",
    });

    // Biddings
    const totalBiddings = await Bidding.countDocuments();

    // Transactions / Revenue
    const transactions = await Transaction.find()
      .sort({ createdAt: -1 })
      .limit(10);
    const recentActivities = transactions.map((t) => ({
      type: t.type,
      user: t.userName,
      competition: t.competitionName,
      amount: t.amount,
      date: formatDate(t.createdAt),
    }));

    // Top Users & Competitions
    const topUsers = await User.find()
      .sort({ winnings: -1 })
      .limit(5)
      .select("name biddings winnings");
    const topCompetitions = await Competition.find()
      .sort({ revenue: -1 })
      .limit(5)
      .select("name entries revenue");

    // --- CHART DATA ---

    // Daily New Users (last 7 days)
    const dailyUsers = [];
    for (const day of last7Days) {
      const count = await User.countDocuments({
        createdAt: {
          $gte: new Date(day + "T00:00:00.000Z"),
          $lte: new Date(day + "T23:59:59.999Z"),
        },
      });
      dailyUsers.push(count);
    }

    // Daily Revenue (last 7 days)
    const revenueTrend = [];
    for (const day of last7Days) {
      const transactionsDay = await Transaction.find({
        createdAt: {
          $gte: new Date(day + "T00:00:00.000Z"),
          $lte: new Date(day + "T23:59:59.999Z"),
        },
      });
      const total = transactionsDay.reduce((sum, t) => sum + t.amount, 0);
      revenueTrend.push(total);
    }

    // Daily Competitions Created (last 7 days)
    const competitionActivity = [];
    for (const day of last7Days) {
      const count = await Competition.countDocuments({
        createdAt: {
          $gte: new Date(day + "T00:00:00.000Z"),
          $lte: new Date(day + "T23:59:59.999Z"),
        },
      });
      competitionActivity.push(count);
    }

    res.status(200).json({
      totalUsers,
      newUsersToday,
      activeCompetitions,
      competitionsEnded,
      totalBiddings,
      recentActivities,
      topUsers,
      topCompetitions,
      chartData: {
        last7Days,
        dailyUsers,
        revenueTrend,
        competitionActivity,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
};
