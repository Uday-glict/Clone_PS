import { GoogleGenerativeAI } from '@google/generative-ai';

// Initialize the Gemini API
const genAI = new GoogleGenerativeAI(import.meta.env.VITE_GEMINI_API_KEY || '');

export const generateTourDescription = async (prompt: string): Promise<string> => {
  try {
    const model = genAI.getGenerativeModel({ model: 'gemini-pro' });
    const result = await model.generateContent(prompt);
    const response = await result.response;
    return response.text();
  } catch (error) {
    console.error('Error generating tour description:', error);
    throw error;
  }
};

export const analyzeContentForTour = async (content: string): Promise<any> => {
  const prompt = `Analyze the following content and suggest tour steps for an onboarding tour. Return a JSON array of steps with title, description, and target element description.

Content: ${content}

Format: [{"title": "Step 1", "description": "Description", "target": "Element description"}]`;

  try {
    const model = genAI.getGenerativeModel({ model: 'gemini-pro' });
    const result = await model.generateContent(prompt);
    const response = await result.response;
    const text = response.text();
    return JSON.parse(text);
  } catch (error) {
    console.error('Error analyzing content:', error);
    throw error;
  }
};