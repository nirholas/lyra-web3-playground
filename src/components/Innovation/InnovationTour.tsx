/**
 * ✨ built by nich
 * 🌐 GitHub: github.com/nirholas
 * 💫 Your creativity knows no bounds 🎨
 */

import { useState } from 'react';
import { X, ArrowRight, ArrowLeft, Sparkles, Rocket } from 'lucide-react';
import { Link } from 'react-router-dom';

interface TourStep {
  title: string;
  description: string;
  feature: string;
  emoji: string;
  gradient: string;
  preview: string;
}

export default function InnovationTour({ onClose }: { onClose: () => void }) {
  const [currentStep, setCurrentStep] = useState(0);

  const steps: TourStep[] = [
    {
      title: 'Welcome to Innovation Mode!',
      description: 'Six concept demos for learning smart contracts. They run in your browser and are simulations or rule-based checks, not production tools.',
      feature: 'Overview',
      emoji: '🚀',
      gradient: 'from-purple-600 to-pink-600',
      preview: '6 concept demos to try'
    },
    {
      title: 'AI Code Whisperer',
      description: 'Rule-based checks for a few well-known vulnerability and gas patterns as you type. No AI model is called, and the voice control is simulated.',
      feature: 'Rule-Based Code Checks',
      emoji: '🧠',
      gradient: 'from-purple-600 to-blue-600',
      preview: 'Flags a few known patterns as you type'
    },
    {
      title: 'Contract Time Machine',
      description: 'Save snapshots of your code, fork them to try alternatives, and run a scripted what-if simulation. Snapshots stay in your browser.',
      feature: 'Time Travel & Forking',
      emoji: '⏰',
      gradient: 'from-indigo-600 to-purple-600',
      preview: 'Snapshots, forks and what-if runs'
    },
    {
      title: 'Ethical Exploit Laboratory',
      description: 'Learn security by attacking your own contracts. Step through 6 simulated attack scenarios, including reentrancy and overflow. Outcomes are scripted, nothing runs against a real contract.',
      feature: 'Security Testing',
      emoji: '🛡️',
      gradient: 'from-red-600 to-orange-600',
      preview: 'Hack yourself before hackers do'
    },
    {
      title: 'Collaborative Arena',
      description: 'Code with scripted AI teammates (CodePilot, Professor AI, Security Auditor) and work through challenges for in-app points. The teammates post canned suggestions.',
      feature: 'AI Collaboration',
      emoji: '👥',
      gradient: 'from-violet-600 to-fuchsia-600',
      preview: 'Scripted teammates, in-app points'
    },
    {
      title: 'Gas Pattern Scanner',
      description: 'Counts gas-heavy patterns in your Solidity (mappings, loops, external calls) and lists the standard fixes. Pattern matching, not a trained model.',
      feature: 'Gas Pattern Scan',
      emoji: '🔮',
      gradient: 'from-cyan-600 to-blue-600',
      preview: 'See which lines usually cost the most gas'
    },
    {
      title: 'Cross-Chain Dream Weaver',
      description: 'A simulated rollout across 8 networks with illustrative cost estimates. Nothing is sent on chain.',
      feature: 'Multi-Chain Simulation',
      emoji: '🌐',
      gradient: 'from-emerald-600 to-teal-600',
      preview: 'Walk through a multi-chain rollout without a wallet'
    },
    {
      title: 'Ready to Build?',
      description: 'Click the "Activate Innovation" button in the sandbox to try all of these concept demos.',
      feature: 'Get Started',
      emoji: '✨',
      gradient: 'from-pink-600 to-purple-600',
      preview: 'Everything runs locally in your browser'
    }
  ];

  const currentStepData = steps[currentStep];

  const nextStep = () => {
    if (currentStep < steps.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      onClose();
    }
  };

  const prevStep = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="relative w-full max-w-2xl bg-gradient-to-br from-gray-900 to-purple-900 rounded-2xl shadow-2xl overflow-hidden">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-10 p-2 bg-white/10 hover:bg-white/20 rounded-lg transition-all"
        >
          <X className="w-5 h-5 text-white" />
        </button>

        {/* Header */}
        <div className={`p-8 bg-gradient-to-r ${currentStepData.gradient} text-white`}>
          <div className="text-6xl mb-4 animate-bounce">{currentStepData.emoji}</div>
          <h2 className="text-3xl font-black mb-2">{currentStepData.title}</h2>
          <p className="text-lg text-white/90">{currentStepData.description}</p>
        </div>

        {/* Content */}
        <div className="p-8 text-white">
          <div className="mb-6">
            <div className="inline-flex items-center space-x-2 px-4 py-2 bg-white/10 rounded-full mb-4">
              <Sparkles className="w-4 h-4 text-yellow-400" />
              <span className="text-sm font-bold">{currentStepData.feature}</span>
            </div>
            <div className="text-2xl font-bold text-purple-200">
              {currentStepData.preview}
            </div>
          </div>

          {/* Feature Highlights */}
          {currentStep === 0 && (
            <div className="grid grid-cols-3 gap-4 mb-6">
              <div className="p-4 bg-white/5 rounded-lg text-center">
                <div className="text-3xl font-black bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent mb-2">
                  6
                </div>
                <div className="text-xs text-purple-200">Concept Demos</div>
              </div>
              <div className="p-4 bg-white/5 rounded-lg text-center">
                <div className="text-3xl font-black bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent mb-2">
                  0
                </div>
                <div className="text-xs text-purple-200">Wallets or AI calls needed</div>
              </div>
              <div className="p-4 bg-white/5 rounded-lg text-center">
                <div className="text-3xl font-black bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent mb-2">
                  8
                </div>
                <div className="text-xs text-purple-200">Blockchain Networks</div>
              </div>
            </div>
          )}

          {/* Progress */}
          <div className="mb-6">
            <div className="flex items-center justify-between text-sm text-purple-200 mb-2">
              <span>Step {currentStep + 1} of {steps.length}</span>
              <span>{Math.round(((currentStep + 1) / steps.length) * 100)}% Complete</span>
            </div>
            <div className="w-full bg-white/10 rounded-full h-2">
              <div
                className={`bg-gradient-to-r ${currentStepData.gradient} h-2 rounded-full transition-all duration-500`}
                style={{ width: `${((currentStep + 1) / steps.length) * 100}%` }}
              />
            </div>
          </div>

          {/* Dots Navigation */}
          <div className="flex items-center justify-center space-x-2 mb-6">
            {steps.map((_, index) => (
              <button
                key={index}
                onClick={() => setCurrentStep(index)}
                className={`w-2 h-2 rounded-full transition-all ${
                  index === currentStep
                    ? 'w-8 bg-white'
                    : index < currentStep
                    ? 'bg-white/50'
                    : 'bg-white/20'
                }`}
              />
            ))}
          </div>

          {/* Navigation Buttons */}
          <div className="flex items-center justify-between">
            <button
              onClick={prevStep}
              disabled={currentStep === 0}
              className="flex items-center space-x-2 px-6 py-3 bg-white/10 hover:bg-white/20 rounded-lg font-medium transition-all disabled:opacity-30 disabled:cursor-not-allowed"
            >
              <ArrowLeft className="w-5 h-5" />
              <span>Previous</span>
            </button>

            {currentStep === steps.length - 1 ? (
              <Link
                to="/sandbox"
                onClick={onClose}
                className="flex items-center space-x-2 px-6 py-3 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 rounded-lg font-bold transition-all shadow-lg"
              >
                <Rocket className="w-5 h-5" />
                <span>Start Building</span>
              </Link>
            ) : (
              <button
                onClick={nextStep}
                className="flex items-center space-x-2 px-6 py-3 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 rounded-lg font-bold transition-all shadow-lg"
              >
                <span>Next</span>
                <ArrowRight className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        {/* Skip Button */}
        <button
          onClick={onClose}
          className="absolute bottom-4 left-1/2 transform -translate-x-1/2 text-sm text-purple-300 hover:text-white transition-all"
        >
          Skip Tour
        </button>
      </div>
    </div>
  );
}
