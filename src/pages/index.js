/**
 * Which component draws each route (src/shared/routes.mjs). A route with no
 * page here is drawn as NotFound, and the server answers it 404.
 */
import About from "./About.jsx";
import Account from "./Account.jsx";
import { CreateAccount, ForgotPassword, ResetPassword, VerifyEmail } from "./AccountForms.jsx";
import Article from "./Article.jsx";
import Blog from "./Blog.jsx";
import Cart from "./Cart.jsx";
import Category from "./Category.jsx";
import Checkout from "./Checkout.jsx";
import Contact from "./Contact.jsx";
import Cookies from "./Cookies.jsx";
import Home from "./Home.jsx";
import NotFound from "./NotFound.jsx";
import Policy from "./Policy.jsx";
import Product from "./Product.jsx";
import Products from "./Products.jsx";
import Track from "./Track.jsx";

export { NotFound };

export const PAGES = {
  home: Home,
  products: Products,
  offers: Products,
  category: Category,
  product: Product,
  cart: Cart,
  checkout: Checkout,
  track: Track,
  about: About,
  contact: Contact,
  policy: Policy,
  cookies: Cookies,
  blog: Blog,
  article: Article,
  account: Account,
  "create-account": CreateAccount,
  "verify-email": VerifyEmail,
  "forgot-password": ForgotPassword,
  "reset-password": ResetPassword,
};
