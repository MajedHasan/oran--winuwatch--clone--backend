import PaymentMethod from "../models/PaymentMethod.js";

export async function addPaymentMethod(req, res, next) {
  try {
    const { type, label, details } = req.body;
    const pm = await PaymentMethod.create({
      user: req.user._id,
      type,
      label,
      details,
      isDefault: req.body.isDefault || false,
    });
    if (pm.isDefault)
      await PaymentMethod.updateMany(
        { user: req.user._id, _id: { $ne: pm._id } },
        { isDefault: false }
      );
    res.status(201).json(pm);
  } catch (err) {
    next(err);
  }
}

export async function listPaymentMethods(req, res, next) {
  try {
    const items = await PaymentMethod.find({ user: req.user._id });
    res.json(items);
  } catch (err) {
    next(err);
  }
}

export async function removePaymentMethod(req, res, next) {
  try {
    await PaymentMethod.deleteOne({ _id: req.params.id, user: req.user._id });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}
