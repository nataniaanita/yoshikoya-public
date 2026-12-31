import { Instagram, Facebook, Twitter } from "lucide-react";

function Footer() {
  return (
    <footer className="bg-white text-center text-sm py-5 mt-auto">
      <div className="flex flex-col items-center gap-3">
        <div className="flex gap-4 mt-6">
          <a href="#" className="text-red-400 global-hover">
            <Instagram />
          </a>
          <a href="#" className="text-red-400 global-hover">
            <Facebook />
          </a>
          <a href="#" className="text-red-400 global-hover">
            <Twitter />
          </a>
        </div>
        <p className="my-4">
          © {new Date().getFullYear()} YoshiKoya. All rights reserved.
        </p>
      </div>
    </footer>
  );
}

export default Footer;
