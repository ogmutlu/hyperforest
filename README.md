<img src="src-tauri/icons/icon.svg" alt="Hyperforest logo" width="96" height="96">

# Hyperforest

Hyperforest is an app for planning goals and tracking focused work. You break a big goal into smaller ones and see them
as a tree. Trees can link to each other, and together they form a forest.

**[Try it in your browser](https://ogmutlu.github.io/hyperforest/)**. You don't need an account, and a short interactive
tutorial shows you around.

![A tree of goals for learning Spanish in Hyperforest, with a running focus timer](docs/screenshot.png)

## What you can do

- **Plan:** build trees out of different kinds of nodes:
  - **goals**
  - **deadlines** with a countdown
  - **habits** that you want to repeat each day, week, or month
  - **readings** with your progress and a link or file
  - **thoughts**, which don't have to belong to a tree
- **Focus:** start a timer on a goal. You see the time for the goal itself and for everything below it.
- **Take notes:** write notes for any node.
- **Group:** put nodes that belong together into a bucket, without changing the tree.
- **Look back:** see your past sessions, your habit calendar, and your achievements.

In the app, trees are called *hypertrees* and nodes are called *vertices*.

## Your first tree

1. Create a hypertree and name it after something you want to achieve.
2. Select a vertex and add smaller goals below it.
3. Double-click a goal to start the focus timer.

The [user guide](docs/GUIDE.md) explains everything else.

## Install it on Linux

Download the `.deb` file from the [latest release](https://github.com/ogmutlu/hyperforest/releases/latest) (Debian,
Ubuntu, and similar systems, x86-64). Then run this in your download folder:

```sh
sudo apt install ./hyperforest_*_amd64.deb
```

## Your data

Your data stays on your device. The browser version keeps it in your browser, so **export a backup before you clear your
browser data**. The desktop app saves it in a folder you choose. You can move your data between the two with export and
import.

## Contributing

Want to build it yourself or look at the code? Start with the [development guide](docs/DEVELOPMENT.md).

## License

[MIT](LICENSE)
