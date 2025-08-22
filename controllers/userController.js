import User from "../models/User.js";

// Get current user's profile
export async function getProfile(req, res, next) {
  try {
    res.json(req.user);
  } catch (err) {
    next(err);
  }
}

// Update own profile
export async function updateProfile(req, res, next) {
  try {
    const u = await User.findById(req.user._id);
    if (!u) return res.status(404).json({ message: "User not found" });
    const { name, email, password } = req.body;
    if (name) u.name = name;
    if (email) u.email = email;
    if (password) u.password = password;
    await u.save();
    res.json({ id: u._id, name: u.name, email: u.email });
  } catch (err) {
    next(err);
  }
}

// List users for admin
export async function listUsers(req, res, next) {
  try {
    const page = Math.max(1, parseInt(req.query.page || "1", 10));
    const limit = Math.min(50, parseInt(req.query.limit || "12", 10));
    const skip = (page - 1) * limit;
    const items = await User.find().skip(skip).limit(limit).select("-password"); // don't send password
    const total = await User.countDocuments();

    // Add daily activity for chart (random example)
    const usersWithActivity = items.map((u) => ({
      id: u._id,
      name: u.name,
      email: u.email,
      role: u.role,
      status: u.status,
      wallet: u.wallet || 0,
      biddings: u.biddings ? u.biddings.length : 0,
      dailyActivity: Array.from({ length: 7 }, () =>
        Math.floor(Math.random() * 10)
      ),
    }));

    res.json({
      items: usersWithActivity,
      page,
      totalPages: Math.ceil(total / limit),
      total,
    });
  } catch (err) {
    next(err);
  }
}

// Update user by admin
export async function updateUserById(req, res, next) {
  try {
    const { id } = req.params;
    const { name, email, role } = req.body;
    const user = await User.findById(id);
    if (!user) return res.status(404).json({ message: "User not found" });

    if (name) user.name = name;
    if (email) user.email = email;
    if (role) user.role = role;

    await user.save();
    res.json({ message: "User updated successfully", user });
  } catch (err) {
    next(err);
  }
}

// Toggle user status
export async function toggleUserStatus(req, res, next) {
  try {
    const { id } = req.params;
    const user = await User.findById(id);
    if (!user) return res.status(404).json({ message: "User not found" });

    user.status = user.status === "active" ? "banned" : "active";
    await user.save();

    res.json({ message: "Status updated", status: user.status });
  } catch (err) {
    next(err);
  }
}
