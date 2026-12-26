// Generated using webpack-cli https://github.com/webpack/webpack-cli
const CopyWebpackPlugin = require("copy-webpack-plugin")
const HtmlWebpackPlugin = require("html-webpack-plugin")
const { CleanWebpackPlugin } = require("clean-webpack-plugin")
const MiniCssExtractPlugin = require("mini-css-extract-plugin")
const WorkboxWebpackPlugin = require("workbox-webpack-plugin")
const path = require("path")
const bundledDungeons = require("./scripts/bundled-dungeons.cjs")

const isProduction = process.env.NODE_ENV == "production"

const stylesHandler = MiniCssExtractPlugin.loader

const config = {
  entry: "./src/index.ts",
  output: {
    path: path.resolve(__dirname, "dist"),
  },
  devServer: {
    open: true,
    setupMiddlewares(middlewares, server) {
      // Netlify uses esbuild for the function's TypeScript imports.
      require("ts-node").register({ transpileOnly: true, preferTsExts: true })
      const { handler } = require("./netlify/functions/dungeon")
      server.app.all("/api/dungeon", async (req, res, next) => {
        try {
          const result = await handler({ httpMethod: req.method, queryStringParameters: req.query })
          res.status(result.statusCode).set(result.headers).send(result.body)
        } catch (error) {
          next(error)
        }
      })
      return middlewares
    },
    watchFiles: ["./scripts/**/*"], // local one-page
    static: {
      directory: path.join(__dirname, "dist"),
    },
    host: "localhost",
  },
  plugins: [
    new HtmlWebpackPlugin({
      template: "./src/index.html",
      templateParameters: () => ({
        dungeons: bundledDungeons(),
        siteOrigin: new URL(process.env.DEPLOY_PRIME_URL || process.env.URL || "https://one-map.netlify.app").origin,
      }),
    }),
    new CopyWebpackPlugin({
      patterns: [{ from: "static" }],
    }),
    new MiniCssExtractPlugin(),
    new CleanWebpackPlugin(),
  ],
  module: {
    rules: [
      {
        test: /\.(ts|tsx)$/i,
        loader: "ts-loader",
        exclude: ["/node_modules/", "/RAW/"],
      },
      {
        test: /\.s[ac]ss$/i,
        use: [stylesHandler, "css-loader", "postcss-loader", "sass-loader"],
      },
      {
        test: /\.(eot|svg|ttf|woff|woff2|png|jpg|gif)$/i,
        type: "asset",
      },

      // Add your rules for custom modules here
      // Learn more about loaders from https://webpack.js.org/loaders/
    ],
  },
  resolve: {
    extensions: [".tsx", ".ts", ".jsx", ".js", "..."],
  },
}

module.exports = () => {
  if (isProduction) {
    config.mode = "production"

    config.plugins.push(new WorkboxWebpackPlugin.GenerateSW())
  } else {
    config.mode = "development"
  }
  return config
}
