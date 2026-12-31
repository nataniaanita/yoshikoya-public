import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Star,
  ArrowDown,
  Instagram,
  Facebook,
  Twitter,
} from "lucide-react";
import ig1 from "../assets/banner1.jpg";
import ig2 from "../assets/banner2.jpg";
import ig3 from "../assets/banner3.jpg";
import ig4 from "../assets/banner4.jpg";

function HomePage() {
  const [isVisible, setIsVisible] = useState(false);
  const [highlightedSection, setHighlightedSection] = useState(0);
  const navigate = useNavigate();

  useEffect(() => {
    setIsVisible(true);

    const interval = setInterval(() => {
      setHighlightedSection((prev) => (prev + 1) % 3);
    }, 3000);

    return () => clearInterval(interval);
  }, []);

  const specialties = [
    "Authentic Japanese Cuisine",
    "Premium Ingredients",
    "Traditional Recipes",
  ];

  const images = [ig1, ig2, ig3, ig4];

  const handleExploreMenuClick = () => {
    const user = localStorage.getItem("loggedUser");
    if (!user) {
      navigate("/login");
    } else {
      navigate("/menu");
    }
  };

  return (
    <div className="min-h-screen font-sans bg-white">
      <div className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gray-50 opacity-50">
          <div className="absolute w-40 h-40 bg-red-100 rounded-full -top-10 -left-10"></div>
          <div className="absolute w-60 h-60 bg-red-50 rounded-full bottom-20 -right-20"></div>
          <div className="absolute w-20 h-20 bg-red-100 rounded-full top-40 right-20"></div>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="flex flex-col md:flex-row items-center pt-13 pb-16 md:pb-24">
            <div
              className={`md:w-1/2 transition-all duration-1000 transform ${isVisible ? "translate-y-0 opacity-100" : "translate-y-12 opacity-0"}`}
            >
              <div className="flex items-center mb-4">
                <div className="h-1 w-10 bg-red-600 mr-3"></div>
                <span className="text-red-600 font-medium tracking-wide">
                  JAPANESE EXCELLENCE
                </span>
              </div>

              <h1 className="text-6xl font-extrabold tracking-tight text-gray-900 sm:text-6xl">
                <span className="block">Welcome to</span>
                <span className="block text-red-600 mt-2">YoshiKoya</span>
              </h1>

              <div className="mt-8 h-16">
                {specialties.map((specialty, index) => (
                  <p
                    key={index}
                    className={`absolute text-xl text-gray-700 font-medium transition-all duration-700 transform ${
                      highlightedSection === index
                        ? "translate-y-0 opacity-100"
                        : "translate-y-6 opacity-0"
                    }`}
                  >
                    <Star className="inline-block h-5 w-5 text-red-500 mr-2 relative bottom-[3px]" />
                    {specialty}
                  </p>
                ))}
              </div>

              <p className="my-3 text-base text-gray-600 sm:text-lg max-w-3xl">
                Lanterns flickered against the deep blue sky, casting golden
                light over a cobbled street. Voices rose in a steady hum, the
                clatter of dishes and hurried footsteps filling the air. You
                realized it was a lively place—a restaurant, somewhere in the
                past. Tempted by the scent, you slowly walked inside. There, you
                met someone—perhaps the owner—who greeted you with a seemingly
                warm welcome, but you didn’t know how to respond. You stood
                there with a puzzled expression, unsure of what to do or say. He
                somehow knew that you were starving and went back to the kitchen
                to prepare some food. He placed the steaming bowl in front of
                you, a soft smile on his face. ‘Eat up,’ he seemed to say
                without words. Then, with a casual gesture, he adjusted the name
                tag on his apron—Yoshi. So that was his name. Yet again, warmth
                spread through you as you took your first bite. To repay his
                kindness, you committed yourself to helping him operate the
                restaurant. Later on, the name of the restaurant became
                YoshiKoya.
              </p>

              <div className="mt-8 flex items-center gap-5">
                <button
                  onClick={handleExploreMenuClick}
                  className="group inline-flex items-center px-6 py-3 border border-transparent text-base font-medium rounded-md shadow-sm text-white bg-red-600 global-hover cursor-pointer transition-colors duration-300"
                >
                  Explore Menu
                  <ArrowRight className="ml-2 h-4 w-4 group-hover:translate-x-1 transition-transform" />
                </button>
                <button
                  onClick={handleExploreMenuClick}
                  className="inline-flex items-center px-6 py-3 border border-red-200 text-base font-medium rounded-md text-red-600 bg-white global-hover transition-colors duration-300 cursor-pointer"
                >
                  Reserve Table
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-gray-50 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-gray-900">
              Follow Our Instagram
            </h2>
            <p className="mt-4 text-lg text-gray-600">
              Stay updated with our latest dishes and promotions
            </p>
          </div>

          <div className="px-16 grid grid-cols-2 md:grid-cols-4 gap-4">
            {images.map((imgSrc, index) => (
              <div
                key={index}
                className="relative overflow-hidden rounded-lg group"
              >
                <img
                  className="w-full h-48 object-cover transform group-hover:scale-105 transition-transform duration-500"
                  src={imgSrc}
                  alt={`Instagram post ${index + 1}`}
                />
              </div>
            ))}
          </div>

          <div className="mt-8 text-center">
            <a
              href="#"
              className="inline-flex items-center text-red-600 font-medium hover:text-red-700"
            >
              See all posts on Instagram
              <ArrowRight className="ml-2 h-4 w-4" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

export default HomePage;
