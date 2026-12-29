// Generated using webpack-cli https://github.com/webpack/webpack-cli
const CopyWebpackPlugin = require("copy-webpack-plugin")
const HtmlWebpackPlugin = require("html-webpack-plugin")
const { CleanWebpackPlugin } = require("clean-webpack-plugin")
const MiniCssExtractPlugin = require("mini-css-extract-plugin")
const WorkboxWebpackPlugin = require("workbox-webpack-plugin")
const path = require("path")
require("ts-node").register({ transpileOnly: true, preferTsExts: true })
const bundledDungeons = require("./scripts/bundled-dungeons.cjs")
const compileBundled = require("./scripts/compile-bundled.cjs")
const { dungeonEndpoint } = require("./lib/compiledDungeon")

const isProduction = process.env.NODE_ENV == "production"

const stylesHandler = MiniCssExtractPlugin.loader

const config = {
  entry: "./src/index.ts",
  output: {
    path: path.resolve(__dirname, "dist"),
    chunkFilename: "[name].[contenthash:8].js",
  },
  // Keep the sanitizer and its sole dependency in one on-demand chunk.
  optimization: { splitChunks: false },
  devServer: {
    open: true,
    setupMiddlewares(middlewares, server) {
      const { respond } = require("./netlify/lib/sharing.cjs")
      server.app.get(["/share/v1/:seed/:token", "/card/v1/:seed/:image"], async (req, res, next) => {
        try {
          const url = new URL(req.originalUrl, req.protocol + "://" + req.get("host"))
          const response = await respond(new Request(url, { method: req.method }))
          res
            .status(response.status)
            .set(Object.fromEntries(response.headers))
            .send(Buffer.from(await response.arrayBuffer()))
        } catch (error) {
          next(error)
        }
      })
      const legacy = require("./netlify/functions/dungeon")
      const compiled = require("./netlify/functions/dungeon-v1")
      server.app.all(["/api/dungeon", dungeonEndpoint], async (req, res, next) => {
        const { handler } = req.path === dungeonEndpoint ? compiled : legacy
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
      patterns: [{ from: "static", globOptions: { ignore: ["**/dungeons/**"] } }],
    }),
    compileBundled,
    new MiniCssExtractPlugin(),
    new CleanWebpackPlugin(),
  ],
  module: {
    rules: [
      {
        test: /\.(ts|tsx)$/i,
        loader: "ts-loader",
        // Let webpack discard compiler-only exports and split dynamic imports.
        options: { compilerOptions: { module: "ESNext", moduleResolution: "node" } },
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

    config.plugins.push(new WorkboxWebpackPlugin.GenerateSW({ exclude: [/^sanitize-map\./, /^dungeons\//, /\.map$/] }))
  } else {
    config.mode = "development"
  }
  return config
}
