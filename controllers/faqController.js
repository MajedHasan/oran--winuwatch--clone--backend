import FAQ from "../models/Faq.js";

// Get all FAQs (optionally filtered by category)
export const getFAQs = async (req, res) => {
  try {
    const { category } = req.query;
    const filter = category ? { category } : {};
    const faqs = await FAQ.find(filter).sort({ order: 1, createdAt: -1 });
    res.json(faqs);
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
};

// Create a new FAQ
export const createFAQ = async (req, res) => {
  try {
    const { category, question, answer, order } = req.body;
    const newFAQ = new FAQ({ category, question, answer, order });
    const savedFAQ = await newFAQ.save();
    res.status(201).json(savedFAQ);
  } catch (error) {
    res.status(400).json({ message: "Invalid data" });
  }
};

// Update FAQ by ID
export const updateFAQ = async (req, res) => {
  try {
    const faq = await FAQ.findById(req.params.id);
    if (!faq) return res.status(404).json({ message: "FAQ not found" });

    const { category, question, answer, order } = req.body;
    faq.category = category || faq.category;
    faq.question = question || faq.question;
    faq.answer = answer || faq.answer;
    faq.order = order !== undefined ? order : faq.order;

    const updatedFAQ = await faq.save();
    res.json(updatedFAQ);
  } catch (error) {
    res.status(400).json({ message: "Invalid data" });
  }
};

// Delete FAQ by ID
export const deleteFAQ = async (req, res) => {
  try {
    const faq = await FAQ.findById(req.params.id);
    if (!faq) return res.status(404).json({ message: "FAQ not found" });

    await faq.remove();
    res.json({ message: "FAQ deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
};
